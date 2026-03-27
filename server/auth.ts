import { Request, Response } from 'express';
import { storage } from './storage';
import { loginSchema } from '@shared/schema';
import { generateToken, AuthRequest } from './middleware';
import { ZodError } from 'zod';
import { fromZodError } from 'zod-validation-error';
import crypto from 'crypto';
import bcrypt from 'bcrypt';
import { sendEmail, emailTemplates } from './emailService';

// In-memory store for magic links (in production, use Redis/DB)
const magicLinkStore = new Map<string, {email: string, expires: Date}>();
// In-memory store for password reset tokens (in production, use Redis/DB)
const passwordResetStore = new Map<string, {userId: number, expires: Date}>();
const SALT_ROUNDS = 10;

// Hash password using bcrypt (secure, salted hashing)
const hashPassword = async (password: string): Promise<string> => {
  return bcrypt.hash(password, SALT_ROUNDS);
};

// Compare password with hashed password
const comparePassword = async (password: string, hashedPassword: string): Promise<boolean> => {
  return bcrypt.compare(password, hashedPassword);
};

export const login = async (req: Request, res: Response) => {
  try {
    // Validate the request body
    const { savedCart, promotionCode, ...credentials } = req.body;
    const validatedCredentials = loginSchema.parse(credentials);

    // Find the user by username
     const user = await storage.getUserByUsername(validatedCredentials.username);

    // Check if user exists
    if (!user) {
      return res.status(401).json({ message: 'Invalid username or password' });
    }

    let isValidPassword = false;
    let needsPasswordUpgrade = false;

    // Try bcrypt first (for new/upgraded passwords)
    isValidPassword = await comparePassword(validatedCredentials.password, user.password);

    // If bcrypt fails, try SHA256 (for legacy passwords)
    if (!isValidPassword) {
      const sha256Hash = crypto.createHash('sha256').update(validatedCredentials.password).digest('hex');
      isValidPassword = user.password === sha256Hash;
      
      if (isValidPassword) {
        needsPasswordUpgrade = true; // Mark for upgrade if SHA256 succeeded
      }
    }

    if (!isValidPassword) {
      return res.status(401).json({ message: 'Invalid username or password' });
    }

    // Automatically upgrade legacy SHA256 passwords to bcrypt
    if (needsPasswordUpgrade) {
      const bcryptHash = await hashPassword(credentials.password);
      await storage.updateUser(user.id, { password: bcryptHash });
      //console.log(`🔐 Upgraded password to bcrypt for user: ${user.username}`);
    }
    // Save cart and promotion code if provided
    if (savedCart || promotionCode) {
      await storage.updateUser(user.id, {
        savedCart: savedCart || null,
        promotionCode: promotionCode || null
      });
      //console.log(`💾 Saved cart and promotion code for user: ${user.username}`);
    }

    // Generate JWT token
    const token = generateToken({
      id: user.id,
      username: user.username,
      isAdmin: user.isAdmin
    });

    // Return user info and token
    res.json({
      user: {
        id: user.id,
        username: user.username,
        name: user.name,
        email: user.email,
        isAdmin: user.isAdmin
      },
      token
    });
  } catch (error) {
    if (error instanceof ZodError) {
      const validationError = fromZodError(error);
      return res.status(400).json({ message: validationError.message });
    }

    console.error('Login error:', error);
    res.status(500).json({ message: 'An error occurred during login' });
  }
};

// Generate and send magic link
export const sendMagicLink = async (req: Request, res: Response) => {
  try {
    const { email, savedCart, promotionCode } = req.body;

    // Find user by email
    const user = await storage.getUserByEmail(email);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    // Save cart and promotion code if provided
    if (savedCart || promotionCode) {
      await storage.updateUser(user.id, {
        savedCart: savedCart || null,
        promotionCode: promotionCode || null
      });
      //console.log(`💾 Saved cart and promotion code for user during magic link request: ${user.username}`);
    }
    // Generate token
    const token = crypto.randomBytes(32).toString('hex');
    const expires = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

    // Store token
    magicLinkStore.set(token, { email, expires });

    // Send email
    const magicLink = `${process.env.APP_URL}/login?token=${token}`;
    await sendEmail({
      to: email,
      subject: 'Your Magic Link',
      content: emailTemplates.magicLink(magicLink),
      isHtml: true
    });

    res.json({ message: 'Magic link sent successfully' });
  } catch (error) {
    console.error('Magic link error:', error);
    res.status(500).json({ message: 'Error sending magic link' });
  }
};

// Verify magic link
export const verifyMagicLink = async (req: Request, res: Response) => {
  try {
    const { token } = req.body;

    // Check if user is already authenticated
    const authHeader = req.headers['authorization'];
    const existingToken = authHeader && authHeader.split(' ')[1];

    if (existingToken) {
      try {
        const jwt = await import('jsonwebtoken');
        const decoded = jwt.verify(existingToken, process.env.JWT_SECRET!) as any;

        // Get user from database to ensure we have the latest data
        const user = await storage.getUserByUsername(decoded.username);
        if (user) {
          // User is already authenticated, clear the magic link token and return success
          magicLinkStore.delete(token);

          return res.json({
            user: {
              id: user.id,
              username: user.username,
              name: user.name,
              email: user.email,
              isAdmin: user.isAdmin
            },
            token: existingToken,
            message: 'Already authenticated'
          });
        }
      } catch (jwtError) {
        // Invalid existing token, proceed with magic link verification
        console.log('Existing token invalid, proceeding with magic link verification');
      }
    }

    const stored = magicLinkStore.get(token);

    if (!stored || stored.expires < new Date()) {
      return res.status(401).json({ message: 'Invalid or expired token' });
    }

    const user = await storage.getUserByEmail(stored.email);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Clear used token
    magicLinkStore.delete(token);

    // Generate JWT
    const authToken = generateToken({
      id: user.id,
      username: user.username,
      isAdmin: user.isAdmin
    });

    res.json({
      user: {
        id: user.id,
        username: user.username,
        name: user.name,
        email: user.email,
        isAdmin: user.isAdmin
      },
      token: authToken
    });
  } catch (error) {
    console.error('Magic link verification error:', error);
    res.status(500).json({ message: 'Error verifying magic link' });
  }
};

export const register = async (req: Request, res: Response) => {
  try {
    // Check if username already exists
    const existingUser = await storage.getUserByUsername(req.body.username);
    if (existingUser) {
      return res.status(400).json({ message: 'Username already exists' });
    }

    // Hash the password before storing
    const hashedPassword = await hashPassword(req.body.password);

    // Create the new user (default to non-admin)
    const newUser = await storage.createUser({
      ...req.body,
      password: hashedPassword,
      isAdmin: false
    });

    // Generate JWT token
    const token = generateToken({
      id: newUser.id,
      username: newUser.username,
      isAdmin: newUser.isAdmin
    });

    // Return user info and token
    res.status(201).json({
      user: {
        id: newUser.id,
        username: newUser.username,
        name: newUser.name,
        email: newUser.email,
        isAdmin: newUser.isAdmin
      },
      token
    });
  } catch (error) {
    if (error instanceof ZodError) {
      const validationError = fromZodError(error);
      return res.status(400).json({ message: validationError.message });
    }

    console.error('Registration error:', error);
    res.status(500).json({ message: 'An error occurred during registration' });
  }
};

export const generateRandomPassword = (): string => {
  const length = 12;
  const charset = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*";
  let password = "";

  for (let i = 0; i < length; i++) {
    password += charset.charAt(Math.floor(Math.random() * charset.length));
  }

  return password;
};
// Send password reset email
export const forgotPassword = async (req: Request, res: Response) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ message: 'Email is required' });
    }

    // Find user by email
    const user = await storage.getUserByEmail(email);
    if (!user) {
      // Don't reveal if user exists or not for security
      return res.json({ message: 'If an account exists with this email, a password reset link has been sent.' });
    }

    // Generate reset token
    const resetToken = crypto.randomBytes(32).toString('hex');
    const expires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    // Store token
    passwordResetStore.set(resetToken, { userId: user.id, expires });

    // Send email
    const resetLink = `${process.env.APP_URL}/reset-password?token=${resetToken}`;
    await sendEmail({
      to: email,
      subject: 'Password Reset Request',
      content: emailTemplates.passwordReset(resetLink, user.name || user.username),
      isHtml: true
    });

    res.json({ message: 'If an account exists with this email, a password reset link has been sent.' });
  } catch (error) {
    console.error('Forgot password error:', error);
    res.status(500).json({ message: 'Error processing password reset request' });
  }
};

// Reset password with token
export const resetPassword = async (req: Request, res: Response) => {
  try {
    const { token, newPassword } = req.body;

    if (!token || !newPassword) {
      return res.status(400).json({ message: 'Token and new password are required' });
    }

    // Validate password strength
    if (newPassword.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters long' });
    }

    // Check token
    const stored = passwordResetStore.get(token);
    if (!stored || stored.expires < new Date()) {
      return res.status(401).json({ message: 'Invalid or expired reset token' });
    }

    // Get user
    const user = await storage.getUserById(stored.userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Hash new password
    const hashedPassword = await hashPassword(newPassword);

    // Update password
    await storage.updateUser(user.id, { password: hashedPassword });

    // Clear used token
    passwordResetStore.delete(token);

    // Send confirmation email
    await sendEmail({
      to: user.email!,
      subject: 'Password Reset Successful',
      content: emailTemplates.passwordResetConfirmation(user.name || user.username),
      isHtml: true
    });

    res.json({ message: 'Password reset successful. You can now login with your new password.' });
  } catch (error) {
    console.error('Reset password error:', error);
    res.status(500).json({ message: 'Error resetting password' });
  }
};
export const auth = {
  register,
  login,
  createUser: storage.createUser,
  getUserById: storage.getUserById,
  updateUser: storage.updateUser,
  deleteUser: storage.deleteUser,
  changePassword: async (req: AuthRequest, res: Response) => {
    try {
      const { userId, currentPassword, newPassword } = req.body;

      if (!newPassword) {
        return res.status(400).json({ message: 'New password is required' });
      }

      if (!currentPassword) {
        return res.status(400).json({ message: 'Current password is required' });
      }

      // Security: ensure the authenticated user can only change their own password.
      // Admins are exempt so they can reset passwords for support purposes.
      const authenticatedUserId = req.user?.id;
      const isAdmin = req.user?.isAdmin;
      if (!isAdmin && authenticatedUserId !== userId) {
        return res.status(403).json({ message: 'Forbidden: You can only change your own password' });
      }

      const user = await storage.getUserById(userId);
      if (!user) {
        return res.status(404).json({ message: 'User not found' });
      }

      // Verify the current password is correct before allowing the change
      const isCurrentPasswordValid = await verifyPassword(currentPassword, user.password);
      if (!isCurrentPasswordValid) {
        return res.status(401).json({ message: 'Current password is incorrect' });
      }

      // Hash the new password before storing
      const hashedPassword = await hashPassword(newPassword);

      await storage.updateUser(userId, { password: hashedPassword });

      // Send confirmation email
      await sendEmail({
        to: user.email,
        subject: 'Your Password Has Been Changed',
        content: emailTemplates.passwordChangeConfirmation(user.name),
        isHtml: true,
      });

      res.json({ message: 'Password changed successfully.' });
    } catch (error) {
      console.error('Change password error:', error);
      res.status(500).json({ message: 'An error occurred during password change' });
    }
  },
  getAllUsers: async (req: Request, res: Response) => {
    try {
      const users = await storage.getAllUsers();
      res.json(users);
    } catch (error) {
      console.error('Get all users error:', error);
      res.status(500).json({ message: 'An error occurred fetching users' });
    }
  },
};