import { Identify, identify, setUserId } from '@amplitude/analytics-browser';
import { Trans } from '@lingui/macro';
import { Button } from '@mui/material';
import { ConnectKitButton } from 'connectkit';
import { useEffect, useRef, useState } from 'react';
import { useModalContext } from 'src/hooks/useModal';
import { useRootStore } from 'src/store/root';
import { AUTH } from 'src/utils/events';
import { useConnect } from 'wagmi';
import { useShallow } from 'zustand/shallow';

import { AvatarSize } from '../Avatar';
import { CompactMode } from '../CompactableTypography';
import { UserDisplay } from '../UserDisplay';
import { connectionWasCancelled, resolveDirectWalletEntry } from './directWalletEntry';

export interface ConnectWalletProps {
  funnel?: string;
  onIsConnecting?: (isConnecting: boolean) => void;
  onClick?: () => void;
  /** Shortens the label to 'Connect' and truncates long ENS names. */
  compact?: boolean;
}

export const ConnectWalletButton: React.FC<ConnectWalletProps> = ({ funnel, onClick, compact }) => {
  const [trackEvent, walletType, account] = useRootStore(
    useShallow((store) => [store.trackEvent, store.walletType, store.account])
  );

  const { connectors, connectAsync } = useConnect();
  const { openReadMode } = useModalContext();
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [entryMode, setEntryMode] = useState<'connect' | 'watch' | 'retry'>('connect');
  const [notice, setNotice] = useState('');

  // Track connection attempt duration
  const [connectionStartTime, setConnectionStartTime] = useState<number | null>(null);
  const previousConnectionState = useRef<boolean>(false);
  const isConnectingRef = useRef<boolean>(false);
  const isConnectedRef = useRef<boolean>(false);

  const connectionAttempts = useRef<number>(0);

  // Track connection state changes
  useEffect(() => {
    if (isConnectingRef.current && !previousConnectionState.current) {
      // Connection attempt started
      setConnectionStartTime(Date.now());
      connectionAttempts.current += 1;
      trackEvent(AUTH.WALLET_CONNECT_START, {
        funnel,
        attempt_number: connectionAttempts.current,
        previous_wallet_type: walletType,
      });
    }

    if (!isConnectingRef.current && previousConnectionState.current) {
      // Connection attempt ended
      const duration = connectionStartTime ? Date.now() - connectionStartTime : 0;

      const walletAddress = account;
      if (walletAddress) {
        setUserId(walletAddress);

        const identifyObj = new Identify()
          .set('wallet_connected', true)
          .set('wallet_type', walletType || 'unknown');

        identify(identifyObj);
      }

      if (isConnectedRef.current) {
        trackEvent(AUTH.WALLET_CONNECT_SUCCESS, {
          funnel,
          wallet_type: walletType,
          connection_duration_ms: duration,
          attempts_until_success: connectionAttempts.current,
        });
      } else {
        trackEvent(AUTH.WALLET_CONNECT_ABORT, {
          funnel,
          connection_duration_ms: duration,
          attempt_number: connectionAttempts.current,
        });
      }
      setConnectionStartTime(null);
    }

    previousConnectionState.current = isConnectingRef.current;
  }, [connectionStartTime, funnel, trackEvent, walletType, account]);

  useEffect(() => {
    if (!account && walletType === undefined) {
      // Wallet disconnected - clear identity
      const identifyObj = new Identify().set('wallet_connected', false).unset('wallet_type');

      identify(identifyObj);

      trackEvent(AUTH.DISCONNECT_WALLET, {
        funnel,
      });
    }
  }, [account, walletType, funnel, trackEvent]);

  return (
    <>
      <ConnectKitButton.Custom>
        {({ isConnected, show, isConnecting }) => {
          // Update refs for tracking
          isConnectingRef.current = isConnecting;
          isConnectedRef.current = isConnected;

          return (
            <Button
              variant="outlined"
              disabled={busy || isConnecting}
              title={notice || undefined}
              aria-label={notice || undefined}
              onClick={async () => {
                if (pending.current) return;
                // Track initial button click
                trackEvent(AUTH.CONNECT_WALLET, {
                  funnel,
                  current_url: window.location.pathname,
                  is_reconnect_attempt: connectionAttempts.current > 0,
                });

                onClick && onClick();
                if (isConnected) {
                  show && show();
                  return;
                }

                pending.current = true;
                setBusy(true);
                setNotice('');
                setEntryMode('connect');
                try {
                  const entry = await resolveDirectWalletEntry(connectors);
                  if (entry.kind === 'watch') {
                    // On mobile browsers without an injected provider, use the
                    // existing explicitly read-only Watch Wallet modal.
                    setEntryMode('watch');
                    setNotice(
                      'No injected wallet detected. View a public account in read-only mode.'
                    );
                    openReadMode();
                  } else if (entry.kind === 'choose') {
                    // Existing picker only: never silently choose between wallets.
                    if (show) show();
                    else {
                      setEntryMode('retry');
                      setNotice('Multiple wallet providers detected. Reopen the wallet picker.');
                    }
                  } else {
                    // This request follows the user's button click; wallet consent
                    // is required. A cancelled request is never retried automatically.
                    await connectAsync({ connector: entry.connector });
                  }
                } catch (error) {
                  setEntryMode('retry');
                  setNotice(
                    connectionWasCancelled(error)
                      ? 'Wallet connection cancelled. Tap to retry.'
                      : 'Wallet connection unavailable. Tap to retry or use Watch Wallet.'
                  );
                } finally {
                  pending.current = false;
                  setBusy(false);
                }
              }}
            >
              {isConnected ? (
                <UserDisplay
                  avatarProps={{ size: AvatarSize.SM }}
                  oneLiner={true}
                  titleProps={{
                    variant: 'buttonM',
                    domainCompactMode: compact ? CompactMode.SM : undefined,
                  }}
                />
              ) : entryMode === 'watch' ? (
                <Trans>Watch Wallet</Trans>
              ) : entryMode === 'retry' ? (
                <Trans>Retry</Trans>
              ) : compact ? (
                <Trans>Connect</Trans>
              ) : (
                <Trans>Connect Wallet</Trans>
              )}
            </Button>
          );
        }}
      </ConnectKitButton.Custom>
    </>
  );
};
