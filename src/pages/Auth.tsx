import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { isInvestorOnly } from '@/lib/investorAccess';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import { VeloDealerLogo } from '@/components/brand/VeloDealerLogo';
import { PasswordFields } from '@/components/PasswordFields';

export default function Auth() {
  const { user, roles, signIn, signUp } = useAuth();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetOpen, setResetOpen] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [signupPassword, setSignupPassword] = useState('');
  const [signupConfirm, setSignupConfirm] = useState('');

  const handleResetPassword = async () => {
    if (!resetEmail) {
      toast({ title: "Enter your email", variant: "destructive" });
      return;
    }
    setResetLoading(true);
    const { supabase } = await import('@/integrations/supabase/client');
    const siteUrl =
      window.location.hostname === 'localhost'
        ? 'https://id-preview--ccc5c487-99e6-4e3f-8a56-0755e4113f30.lovable.app'
        : window.location.origin;
    const { error } = await supabase.functions.invoke('send-password-reset', {
      body: { email: resetEmail, origin: siteUrl },
    });
    setResetLoading(false);
    if (error) {
      toast({ title: "Error sending reset email", description: error.message, variant: "destructive" });
    } else {
      toast({
        title: "Password reset email sent",
        description: "If that address has an account, a reset link is on its way.",
      });
      setResetOpen(false);
      setResetEmail('');
    }
  };

  // A store approved on Shopify comes back here with a one-time code; keep it (also for people
  // already signed in) until Settings attaches the store to their dealership.
  const shopifyClaim = new URLSearchParams(window.location.search).get('claim');
  if (shopifyClaim) localStorage.setItem('shopify_claim', shopifyClaim);

  if (user) {
    return <Navigate to={isInvestorOnly(roles) ? "/investor" : "/dashboard"} replace />;
  }

  const handleSignIn = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const email = formData.get('email') as string;
    const password = formData.get('password') as string;

    setLoading(true);
    const { error } = await signIn(email, password);
    setLoading(false);

    if (error) {
      toast({
        title: "Error signing in",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleSignUp = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const name = formData.get('name') as string;
    const email = formData.get('email') as string;
    const businessName = formData.get('business_name') as string;

    if (signupPassword.length < 6) {
      toast({ title: 'Password too short', description: 'Use at least 6 characters.', variant: 'destructive' });
      return;
    }
    if (signupPassword !== signupConfirm) {
      toast({ title: 'Passwords do not match', variant: 'destructive' });
      return;
    }

    setLoading(true);
    const { error } = await signUp(email, signupPassword, name, businessName || undefined);
    setLoading(false);

    if (error) {
      toast({
        title: "Error creating account",
        description: error.message,
        variant: "destructive",
      });
    } else {
      toast({
        title: "Account created",
        description: "Please check your email to verify your account. Your business will be activated once approved by VeloDealer.",
      });
    }
  };

  const shopifyParams = new URLSearchParams(window.location.search);
  const shopifyResult = shopifyParams.get('shopify');
  const shopifyShop = shopifyParams.get('shop');

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mb-4 flex justify-center">
            <VeloDealerLogo className="h-14" />
          </div>
          <CardTitle className="sr-only">VeloDealer</CardTitle>
          <CardDescription>Dealer management for the used bike trade</CardDescription>
        </CardHeader>
        <CardContent>
          {shopifyParams.get('reset') === '1' && (
            <div className="mb-4 rounded-lg border border-accent bg-accent/10 p-3 text-sm">
              <div className="font-medium">Password updated</div>
              <div className="text-muted-foreground">Please sign in with your new password.</div>
            </div>
          )}
          {shopifyResult === 'connected' && (
            <div className="mb-4 rounded-lg border border-accent bg-accent/10 p-3 text-sm">
              <div className="font-medium">
                {shopifyShop ? `${shopifyShop} is connected` : 'Your Shopify store is connected'}
              </div>
              <div className="text-muted-foreground">
                Create your VeloDealer account or sign in and your store will be ready to use.
              </div>
            </div>
          )}
          {shopifyResult === 'error' && (
            <div className="mb-4 rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm">
              <div className="font-medium">Your Shopify store could not be connected</div>
              <div className="text-muted-foreground">
                {shopifyParams.get('message') || 'Please try installing the app again from Shopify.'}
              </div>
            </div>
          )}
          <Tabs defaultValue="signin" className="w-full">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="signin">Sign In</TabsTrigger>
              <TabsTrigger value="signup">Sign Up</TabsTrigger>
            </TabsList>
            
            <TabsContent value="signin">
              <form onSubmit={handleSignIn} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="signin-email">Email</Label>
                  <Input
                    id="signin-email"
                    name="email"
                    type="email"
                    placeholder="Enter your email"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="signin-password">Password</Label>
                  <Input
                    id="signin-password"
                    name="password"
                    type="password"
                    placeholder="Enter your password"
                    required
                  />
                </div>
                <Button type="submit" className="w-full" disabled={loading}>
                  {loading ? "Signing in..." : "Sign In"}
                </Button>
                <Button
                  type="button"
                  variant="link"
                  className="w-full"
                  onClick={() => setResetOpen((v) => !v)}
                >
                  Forgot password?
                </Button>
                {resetOpen && (
                  <div className="space-y-2 pt-2 border-t">
                    <Label htmlFor="reset-email">Reset password email</Label>
                    <Input
                      id="reset-email"
                      type="email"
                      placeholder="Enter your email"
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      className="w-full"
                      onClick={handleResetPassword}
                      disabled={resetLoading}
                    >
                      {resetLoading ? "Sending..." : "Send reset link"}
                    </Button>
                  </div>
                )}
              </form>
            </TabsContent>
            
            <TabsContent value="signup">
              <form onSubmit={handleSignUp} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="signup-name">Name</Label>
                  <Input
                    id="signup-name"
                    name="name"
                    type="text"
                    placeholder="Enter your full name"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="signup-business">Business name</Label>
                  <Input
                    id="signup-business"
                    name="business_name"
                    type="text"
                    placeholder="e.g. Acme Cycles"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="signup-email">Email</Label>
                  <Input
                    id="signup-email"
                    name="email"
                    type="email"
                    placeholder="Enter your email"
                    required
                  />
                </div>
                <PasswordFields
                  password={signupPassword}
                  confirm={signupConfirm}
                  onPasswordChange={setSignupPassword}
                  onConfirmChange={setSignupConfirm}
                  passwordId="signup-password"
                  confirmId="signup-confirm"
                  passwordLabel="Password"
                />
                <Button type="submit" className="w-full" disabled={loading}>
                  {loading ? "Creating account..." : "Create Account"}
                </Button>
              </form>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}