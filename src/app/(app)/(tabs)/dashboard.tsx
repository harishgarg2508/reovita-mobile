import { DashboardGreeting } from '@widgets/app-shell';
import { DashboardHome } from '@widgets/dashboard-home';

// Home tab. The theme follows the phone's setting, so there is no toggle here.
export default function DashboardRoute() {
  return <DashboardHome greeting={<DashboardGreeting />} />;
}
