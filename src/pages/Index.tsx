import { useNavigate } from "react-router-dom";
import { LogOut } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";

const Index = () => {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  const onSignOut = async () => {
    await signOut();
    navigate("/signin", { replace: true });
  };

  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-4 bg-background px-4">
      <p className="text-sm text-muted-foreground">Signed in as {user?.name}</p>
      <Button variant="outline" onClick={onSignOut}>
        <LogOut className="size-4" />
        Sign out
      </Button>
    </div>
  );
};

export default Index;
