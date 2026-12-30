import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { AlertCircle, CheckCircle2, Lock, Mail } from 'lucide-react';
import { useAuth, getHomePathForRole } from '@/context/AuthContext';
import { ApiError } from '@/lib/api';
import { BrandLogo } from '@/components/BrandLogo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import { toast } from '@/components/ui/use-toast';

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const fromPath = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      const errs = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        email: errs.email?.[0],
        password: errs.password?.[0],
      });
      return;
    }

    setSubmitting(true);
    try {
      const user = await login(parsed.data.email, parsed.data.password);
      toast({
        variant: 'success',
        title: `Welcome back, ${user.name}`,
        description: `Signed in to your ${user.role.toLowerCase()} workspace.`,
      });
      const fallback = getHomePathForRole(user.role);
      const isAllowedRedirect =
        fromPath && fromPath.startsWith(`/${user.role.toLowerCase()}`);
      navigate(isAllowedRedirect ? fromPath : fallback, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setFormError(err.message);
      } else {
        setFormError('Unable to reach the server. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-background lg:grid-cols-2">
      {/* Left institutional panel */}
      <div className="hidden flex-col justify-between bg-navy p-10 text-white lg:flex">
        <BrandLogo inverted />
        <div className="max-w-md space-y-6">
          <h1 className="text-3xl font-bold leading-tight tracking-tight">
            Structured civic issue tracking from report to verified closure.
          </h1>
          <p className="text-sm leading-relaxed text-white/80">
            CivicFix connects residents, municipal administrators, and field crews in one
            accountable workflow with clear SLA deadlines and real-time updates.
          </p>
          <ul className="space-y-3 text-sm text-white/90">
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-light" />
              <span>Citizens submit geo-tagged reports with photo evidence</span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-light" />
              <span>Admins verify, prioritize (24h / 72h / 7d SLA), and assign crews</span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-light" />
              <span>Field workers resolve tasks with verifiable after-repair photos</span>
            </li>
          </ul>
        </div>
        <p className="text-xs text-white/60">
          CivicFix Municipal Operations Platform &middot; Role-protected access
        </p>
      </div>

      {/* Right login form */}
      <div className="flex flex-col items-center justify-center px-4 py-10 sm:px-6">
        <div className="mb-8 lg:hidden">
          <BrandLogo />
        </div>

        <Card className="w-full max-w-md">
          <CardHeader className="space-y-1">
            <CardTitle className="text-2xl">Sign in to CivicFix</CardTitle>
            <CardDescription>
              Use your registered citizen account or staff credentials.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-900"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="login-email">Email address</Label>
                <div className="relative">
                  <Mail
                    className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    aria-invalid={Boolean(fieldErrors.email)}
                    aria-describedby={fieldErrors.email ? 'login-email-error' : undefined}
                    className="pl-9"
                  />
                </div>
                {fieldErrors.email && (
                  <p id="login-email-error" className="text-xs font-medium text-red-700">
                    {fieldErrors.email}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="login-password">Password</Label>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    id="login-password"
                    type="password"
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    aria-invalid={Boolean(fieldErrors.password)}
                    aria-describedby={fieldErrors.password ? 'login-password-error' : undefined}
                    className="pl-9"
                  />
                </div>
                {fieldErrors.password && (
                  <p id="login-password-error" className="text-xs font-medium text-red-700">
                    {fieldErrors.password}
                  </p>
                )}
              </div>

              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? (
                  <>
                    <Spinner className="h-4 w-4 text-white" label="Signing in" />
                    Signing in…
                  </>
                ) : (
                  'Sign in'
                )}
              </Button>
            </form>

            <div className="mt-6 border-t border-border pt-4 text-center text-sm text-muted-foreground">
              New resident?{' '}
              <Link to="/register" className="font-medium text-teal hover:underline">
                Create a citizen account
              </Link>
            </div>
            <p className="mt-3 text-center text-xs text-muted-foreground">
              Admin and worker accounts are provisioned by the municipality.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
