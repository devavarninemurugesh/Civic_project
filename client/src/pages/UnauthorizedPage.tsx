import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth, getHomePathForRole } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export function UnauthorizedPage() {
  const { user } = useAuth();
  const homePath = user ? getHomePathForRole(user.role) : '/login';

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <Card className="w-full max-w-md text-center">
        <CardHeader>
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-700">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <CardTitle>Access restricted</CardTitle>
          <CardDescription>
            Your current role does not have permission to view this workspace.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex justify-center">
          <Button asChild>
            <Link to={homePath}>Return to my workspace</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
