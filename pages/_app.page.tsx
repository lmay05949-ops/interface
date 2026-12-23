// Dedicated HOLD shell. Existing upstream protocol source stays in the repository,
// but none of its wallet providers, transaction modals or signing controls mount.
import { AaveClient } from '@aave/react';
import { SDK_ENVIRONMENT } from 'src/utils/sdkEnvironment';
import EwbDashboard from 'src/modules/ewb/EwbDashboard';

// Preserve existing SDK import compatibility for the unmounted upstream modules.
export const client = AaveClient.create({ environment: SDK_ENVIRONMENT });
export default function MyApp() {
  return <EwbDashboard />;
}
