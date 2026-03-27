import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

// JWT secret — must be set as an environment variable. Server refuses to start if missing.
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  console.error('FATAL: JWT_SECRET environment variable is not set. Server cannot start.');
  process.exit(1);
}

export interface AuthRequest extends Request {
  user?: {
    id: number;
    username: string;
    isAdmin: boolean;
  };
}

// Generate JWT token
export const generateToken = (user: { id: number; username: string; isAdmin: boolean }) => {
  return jwt.sign(user, JWT_SECRET, { expiresIn: '30d' }); // Extended to 30 days
};

// Middleware to verify JWT token
export const authenticateToken = (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ message: 'Access token required' });
  }

  try {
    const user = jwt.verify(token, JWT_SECRET) as any;
    req.user = user;
    next();
  } catch (err) {
    console.error('Token verification error:', err);
    if (err instanceof Error && err.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Token expired', expired: true });
    }
    return res.status(403).json({ message: 'Forbidden: Invalid token' });
  }
};

// Middleware to ensure user is admin
export const requireAdmin = (req: AuthRequest, res: Response, next: NextFunction) => {
  if (!req.user) {
    return res.status(401).json({ message: 'Unauthorized: Authentication required' });
  }

  if (!req.user.isAdmin) {
    return res.status(403).json({ message: 'Forbidden: Admin access required' });
  }

  next();
};