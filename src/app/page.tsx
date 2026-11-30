import { getCurrentUser } from "@/lib/session";
import { getEffectiveMatrix } from "@/lib/permissions";
import { LoginCard } from "@/components/rbac/LoginCard";
import { Dashboard } from "@/components/rbac/Dashboard";

export default async function Home() {
  const currentUser = await getCurrentUser();

  if (!currentUser) {
    return <LoginCard />;
  }

  return (
    <Dashboard
      user={{
        id: currentUser.id,
        username: currentUser.username,
        name: currentUser.name,
        role: currentUser.role,
        permissions: (await getEffectiveMatrix())[currentUser.role],
        mustChangePassword: currentUser.mustChangePassword,
      }}
    />
  );
}
