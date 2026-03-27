import { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { useAuth } from "@/hooks/useAuth";
import { useSettings } from "@/context/SettingsContext";
import { useCart } from "@/context/CartContext";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Card,
  CardContent,
  CardHeader,
  CardFooter,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Smartphone, Loader2, Eye, EyeOff } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useGlobalLoading } from "@/hooks/useGlobalLoading";
import { useTheme } from "@/components/ui/theme-provider";
// Login form schema
const loginSchema = z.object({
  username: z.string().min(1, "Username is required"),
  password: z.string().min(1, "Password is required"),
});

// Registration form schema
const registerSchema = z.object({
  username: z.string().min(3, "Username must be at least 3 characters"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  name: z.string().min(1, "Name is required"),
  email: z.string().email("Invalid email address"),
});

type LoginFormValues = z.infer<typeof loginSchema>;
type RegisterFormValues = z.infer<typeof registerSchema>;

const Login = () => {
  const [_, setLocation] = useLocation();
  const { login, register, verifyMagicLink, isLoading, error, setAuth } =
    useAuth();
  const { dispatch: cartDispatch } = useCart();
  const { toast } = useToast();
  const settings = useSettings();
  const { theme, setTheme } = useTheme();
  const [activeTab, setActiveTab] = useState<string>("login");
  const [showPassword, setShowPassword] = useState(false);
  const [isMagicLinkLoading, setIsMagicLinkLoading] = useState(false);
  const [isVerifyingMagicLink, setIsVerifyingMagicLink] = useState(false);
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [forgotPasswordEmail, setForgotPasswordEmail] = useState("");
  const [isForgotPasswordLoading, setIsForgotPasswordLoading] = useState(false);
  const { showLoader, hideLoader } = useGlobalLoading();
  const defaultLogo = "/uploads/logos/logo-1755069726118-980710386.png";
  const [logoSrc, setLogoSrc] = useState(defaultLogo);

  useEffect(() => {
    const newLogo = theme === "dark" ? settings.darkLogo : settings.logo;
    if (newLogo) {
      const img = new Image();
      img.src = newLogo;
      img.onload = () => setLogoSrc(newLogo); // swap only when loaded
    }
  }, [theme, settings]);
  // Check for magic link token in URL on component mount
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const token = urlParams.get("token");
    const expired = urlParams.get("expired");

    if (expired) {
      toast({
        title: "Session Expired",
        description: "Your session has expired. Please login again.",
        variant: "destructive",
      });
      // Clean up URL
      window.history.replaceState({}, document.title, window.location.pathname);
    }
    if (token && !isVerifyingMagicLink) {
      verifyMagicLinkToken(token);
    }
  }, []);

  const verifyMagicLinkToken = async (token: string) => {
    setIsVerifyingMagicLink(true);
    try {
      // Get redirect parameter before clearing URL
      const urlParams = new URLSearchParams(window.location.search);
      const redirect = urlParams.get("redirect");
      // Clear the token from URL immediately to prevent re-verification
      window.history.replaceState({}, document.title, window.location.pathname);

      await verifyMagicLink(token);

      toast({
        title: "Login successful",
        description: "You have been logged in via magic link",
      });
      // Check for redirect parameter first
      if (redirect) {
        setLocation(redirect);
        return;
      }
      // Check if there are items in cart
      const savedCart = localStorage.getItem("cart");
      if (savedCart) {
        try {
          const cartData = JSON.parse(savedCart);
          if (cartData.items && cartData.items.length > 0) {
            setLocation("/cart");
            return;
          }
        } catch (e) {
          console.error("Error parsing cart data:", e);
        }
      }
      setLocation("/my-account");
    } catch (error) {
      console.error("Magic link verification error:", error);
      toast({
        title: "Magic link verification failed",
        description:
          "The magic link is invalid, has expired, or has already been used",
        variant: "destructive",
      });
    } finally {
      setIsVerifyingMagicLink(false);
    }
  };

  // Login form
  const loginForm = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      username: "",
      password: "",
    },
  });
  const onLoginSubmit = async (data: LoginFormValues) => {
    try {
      showLoader("Signing you in...");
      // Save current cart and promotion code before login
      const currentCart = localStorage.getItem("cart");
      const currentPromotionCode = localStorage.getItem("promotionCode");
      // Login will throw an error if it fails, otherwise it succeeds
       await login(data.username, data.password, currentCart, currentPromotionCode);
      // Get the token that was just set by login
      const token = localStorage.getItem("authToken");
      if (token) {
        // Restore saved cart and promotion code
        try {
          const cartResponse = await fetch("/api/user/get-saved-cart", {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          });

          if (cartResponse.ok) {
            const { savedCart, promotionCode } = await cartResponse.json();

            if (savedCart) {
              localStorage.setItem("cart", JSON.stringify(savedCart));
              // Dispatch to update cart state immediately
              setTimeout(() => {
                cartDispatch({ type: "LOAD_CART", payload: savedCart });
              }, 0);
            }

            if (promotionCode) {
              localStorage.setItem("promotionCode", promotionCode);
            }
          }
        } catch (error) {
          console.error("Error restoring cart:", error);
        }

        toast({
          title: "Login successful",
          description: "Welcome back!",
        });
        // Check for redirect parameter
        const urlParams = new URLSearchParams(window.location.search);
        const redirect = urlParams.get("redirect");

        if (redirect) {
          setLocation(redirect);
          return;
        }
        // Check if there are items in cart
        const savedCart = localStorage.getItem("cart");
        if (savedCart) {
          try {
            const cartData = JSON.parse(savedCart);
            if (cartData.items && cartData.items.length > 0) {
              setLocation("/cart");
              return;
            }
          } catch (e) {
            console.error("Error parsing cart data:", e);
          }
        }

        setLocation("/my-account");
      }
    } catch (err) {
      console.error("Login error:", err);
    } finally {
      hideLoader();
    }
  };
  const onMagicLinkSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsMagicLinkLoading(true);
    try {
      const formData = new FormData(e.currentTarget);
      const email = formData.get("email") as string;
      // Save current cart and promotion code before magic link request
      const currentCart = localStorage.getItem("cart");
      const currentPromotionCode = localStorage.getItem("promotionCode");
      const response = await fetch("/api/auth/magic-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          savedCart: currentCart ? JSON.parse(currentCart) : null,
          promotionCode: currentPromotionCode
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to send magic link");
      }

      toast({
        title: "Magic link sent",
        description: "Check your email for the login link",
      });
    } catch (err) {
      // Change 3: Smart error — detect unregistered email and guide to registration
      const errorMessage =
        err instanceof Error ? err.message : "Failed to send magic link";
      const isNotFound =
        errorMessage.toLowerCase().includes("not found") ||
        errorMessage.toLowerCase().includes("no account") ||
        errorMessage.toLowerCase().includes("not registered") ||
        errorMessage.toLowerCase().includes("does not exist");
      if (isNotFound) {
        toast({
          title: "No account found",
          description:
            "This email isn't registered yet. Click 'Start Business Registration' above to create your account.",
          variant: "destructive",
        });
      } else {
        toast({
          title: "Error",
          description: errorMessage,
          variant: "destructive",
        });
      }
    } finally {
      setIsMagicLinkLoading(false);
    }
  };

  const onForgotPasswordSubmit = async (
    e: React.FormEvent<HTMLFormElement>,
  ) => {
    e.preventDefault();
    setIsForgotPasswordLoading(true);
    try {
      const response = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: forgotPasswordEmail }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to send reset email");
      }

      toast({
        title: "Password reset email sent",
        description: data.message,
      });

      setShowForgotPassword(false);
      setForgotPasswordEmail("");
    } catch (err) {
      const errorMessage =
        err instanceof Error ? err.message : "Failed to send reset email";
      toast({
        title: "Error",
        description: errorMessage,
        variant: "destructive",
      });
    } finally {
      setIsForgotPasswordLoading(false);
    }
  };

  // Show loading state while verifying magic link
  if (isVerifyingMagicLink) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-50 px-4">
        <div className="w-full max-w-md text-center">
          <div className="flex items-center justify-center mb-8">
            <Smartphone className="h-10 w-10 text-primary mr-2" />
            <h1 className="text-3xl font-bold text-primary">
              {settings.siteName}
            </h1>
          </div>
          <Card>
            <CardContent className="pt-6">
              <div className="flex flex-col items-center space-y-4">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                <p className="text-lg font-medium">Verifying magic link...</p>
                <p className="text-sm text-muted-foreground">
                  Please wait while we log you in
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }
  return (
    <div className="flex items-center justify-center min-h-screen bg-background px-4">
      <div className="w-full max-w-md">
        <div className="flex items-center justify-center mb-8">
          <Link href="/" className="text-xl font-bold text-primary">
            <img
              src={logoSrc}
              alt={settings.siteName}
              className="h-[4rem] object-contain mr-2"
            />
          </Link>

          {/* <Smartphone className="h-10 w-10 text-primary mr-2" />
          <h1 className="text-3xl font-bold text-primary">
            {settings.siteName}
          </h1> */}
        </div>

        {/* Change 1: New customer banner — prominent, above all login options */}
        <div className="mb-4 rounded-lg border border-primary/25 bg-primary/5 p-4 text-center">
          <p className="font-semibold text-foreground">New to Revent Business?</p>
          <p className="text-sm text-muted-foreground mt-1 mb-3">
            Rent laptops, mobiles &amp; tablets for your team. Takes 3 minutes to register.
          </p>
          <Button className="w-full" onClick={() => setLocation("/registration")}>
            Start Business Registration →
          </Button>
        </div>

        <div className="relative my-4">
          <div className="absolute inset-0 flex items-center">
            <span className="w-full border-t" />
          </div>
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-background px-2 text-muted-foreground">
              Already have an account? Sign in below
            </span>
          </div>
        </div>

        <Tabs
          defaultValue="login"
          value={activeTab}
          onValueChange={setActiveTab}
        >
          <TabsList className="grid w-full grid-cols-2 mb-6">
            <TabsTrigger
              value="login"
              className="data-[state=active]:bg-primary data-[state=active]:text-white"
            >
              Login
            </TabsTrigger>
            <TabsTrigger
              value="magic"
              className="data-[state=active]:bg-primary data-[state=active]:text-white"
            >
              Magic Link
            </TabsTrigger>
          </TabsList>

          <TabsContent value="login">
            <Card>
              <CardHeader>
                <CardTitle>Sign In</CardTitle>
                <CardDescription>
                  Enter your credentials to access your account
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Form {...loginForm}>
                  <form
                    onSubmit={loginForm.handleSubmit(onLoginSubmit)}
                    className="space-y-4"
                  >
                    <FormField
                      control={loginForm.control}
                      name="username"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Username</FormLabel>
                          <FormControl>
                            <Input
                              placeholder="Enter your username"
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={loginForm.control}
                      name="password"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Password</FormLabel>
                          <FormControl>
                            <div className="relative">
                              <Input
                                type={showPassword ? "text" : "password"}
                                placeholder="Enter your password"
                                {...field}
                              />
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="absolute right-2 top-1/2 -translate-y-1/2"
                                onClick={() => setShowPassword(!showPassword)}
                              >
                                {showPassword ? (
                                  <EyeOff className="h-4 w-4" />
                                ) : (
                                  <Eye className="h-4 w-4" />
                                )}
                              </Button>
                            </div>
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    {error && <p className="text-red-500 text-sm">{error}</p>}
                    <div className="flex items-center justify-end">
                      <Button
                        type="button"
                        variant="link"
                        className="text-sm p-0 h-auto"
                        onClick={() => setShowForgotPassword(true)}
                      >
                        Forgot password?
                      </Button>
                    </div>
                    <Button
                      type="submit"
                      className="w-full"
                      disabled={isLoading}
                    >
                      {isLoading ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Signing in...
                        </>
                      ) : (
                        "Sign In"
                      )}
                    </Button>
                  </form>
                </Form>
              </CardContent>
              <CardFooter className="flex justify-center">
                <p className="text-sm text-gray-500">
                  Don't have an account?{" "}
                  <Button
                    variant="link"
                    className="text-primary p-0"
                    onClick={() => setLocation("/registration")}
                  >
                    Business Registration
                  </Button>
                </p>
              </CardFooter>
            </Card>
          </TabsContent>
          <TabsContent value="magic">
            <Card>
              <CardHeader>
                <CardTitle>Magic Link Login</CardTitle>
                <CardDescription>
                  Receive a login link via email
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={onMagicLinkSubmit} className="space-y-4">
                  <div className="space-y-2">
                    <label
                      htmlFor="magic-email"
                      className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                    >
                      Email
                    </label>
                    <Input
                      id="magic-email"
                      type="email"
                      name="email"
                      placeholder="Enter your email"
                      required
                    />
                  </div>
                  <Button
                    type="submit"
                    className="w-full"
                    disabled={isMagicLinkLoading}
                  >
                    {isMagicLinkLoading ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Sending...
                      </>
                    ) : (
                      "Send Magic Link"
                    )}
                  </Button>
                  {/* Change 2: Clarify magic link is for registered users only */}
                  <p className="text-xs text-center text-muted-foreground pt-1">
                    This sends a login link to your <strong>registered</strong> email.{" "}
                    <Button
                      type="button"
                      variant="link"
                      className="text-xs p-0 h-auto text-primary"
                      onClick={() => setLocation("/registration")}
                    >
                      New here? Register instead
                    </Button>
                  </p>
                </form>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
      {/* Forgot Password Dialog */}
      <Dialog open={showForgotPassword} onOpenChange={setShowForgotPassword}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset Password</DialogTitle>
            <DialogDescription>
              Enter your email address and we'll send you a link to reset your
              password.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onForgotPasswordSubmit}>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <label htmlFor="forgot-email" className="text-sm font-medium">
                  Email Address
                </label>
                <Input
                  id="forgot-email"
                  type="email"
                  placeholder="Enter your email"
                  value={forgotPasswordEmail}
                  onChange={(e) => setForgotPasswordEmail(e.target.value)}
                  required
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setShowForgotPassword(false);
                  setForgotPasswordEmail("");
                }}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isForgotPasswordLoading}>
                {isForgotPasswordLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Sending...
                  </>
                ) : (
                  "Send Reset Link"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Login;
