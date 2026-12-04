import { useState } from 'react';
import type { AppUser } from '@/lib/types';
import { LoginScreen } from '@/components/LoginScreen';
import { AdminDashboard } from '@/dashboards/AdminDashboard';
import { UserDashboard } from '@/dashboards/UserDashboard';
import { ParentDashboard } from '@/dashboards/ParentDashboard';
import { ChildDashboard } from '@/dashboards/ChildDashboard';

function App() {
  const [user, setUser] = useState<AppUser | null>(null);

  if (!user) {
    return <LoginScreen onSignedIn={setUser} />;
  }

  const signOut = () => setUser(null);

  switch (user.role) {
    case 'admin':
      return <AdminDashboard user={user} onSignOut={signOut} />;
    case 'parent':
      return <ParentDashboard user={user} onSignOut={signOut} />;
    case 'child':
      return <ChildDashboard user={user} onSignOut={signOut} />;
    default:
      return <UserDashboard user={user} onSignOut={signOut} />;
  }
}

export default App;
