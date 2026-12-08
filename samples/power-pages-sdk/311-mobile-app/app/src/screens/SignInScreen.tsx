import React, {useEffect, useState} from 'react';
import {
  AccessibilityInfo,
  StatusBar,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Svg, {Defs, LinearGradient, Path, Rect, Stop} from 'react-native-svg';
import {isConfigured, config} from '../config';
import {explain} from '../services/api';
import {Button, Icon, colors, type IconName} from '../ui';

const PROMISES: {icon: IconName; text: string}[] = [
  {icon: 'camera', text: 'Snap a photo and report in under a minute'},
  {icon: 'pin', text: 'Tell the city exactly where it is'},
  {icon: 'bolt', text: 'Follow every step until it is fixed'},
];

export function SignInScreen({
  onSignIn,
  notice,
}: {
  onSignIn: () => Promise<void>;
  notice?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const ready = isConfigured();
  const insets = useSafeAreaInsets();
  const {width} = useWindowDimensions();
  const message = error ?? notice;

  useEffect(() => {
    if (message) {
      AccessibilityInfo.announceForAccessibility(message);
    }
  }, [message]);

  async function go() {
    setBusy(true);
    setError(undefined);
    try {
      await onSignIn();
    } catch (e) {
      // Closing the Microsoft page isn't an error. iOS reports it as "general error -3".
      const cancelled = /cancel|appauth\.general error -3/i.test(
        String((e as Error)?.message ?? ''),
      );
      setError(
        cancelled
          ? undefined
          : explain(e, 'Sign-in did not finish. Please try again.'),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={s.wrap}>
      <StatusBar
        barStyle="light-content"
        backgroundColor="transparent"
        translucent
      />
      <Skyline width={width} />
      <View
        style={[
          s.content,
          {paddingTop: insets.top + 28, paddingBottom: insets.bottom + 24},
        ]}>
        <View style={s.brand}>
          <View style={s.badge}>
            <Text style={s.badgeText}>311</Text>
          </View>
          <Text style={s.brandText}>City Services</Text>
        </View>

        <View style={{flex: 1, justifyContent: 'center'}}>
          <Text accessibilityRole="header" style={s.headline}>
            See it. Snap it.{'\n'}
            <Text style={{color: colors.signal}}>Get it fixed.</Text>
          </Text>
          <Text style={s.lead}>
            Potholes, broken streetlights, overflowing bins. Tell the city in a
            few taps.
          </Text>
          <View style={{marginTop: 32, gap: 18}}>
            {PROMISES.map(p => (
              <View key={p.text} style={s.promise}>
                <View style={s.promiseIcon}>
                  <Icon name={p.icon} size={20} color={colors.signal} />
                </View>
                <Text style={s.promiseText}>{p.text}</Text>
              </View>
            ))}
          </View>
        </View>

        {!ready && (
          <Text style={s.note}>
            This app is not connected to a site yet. Run
            scripts/connect-mobile-app.mjs, then rebuild the app.
          </Text>
        )}
        {message ? <Text style={s.note}>{message}</Text> : null}
        <Button
          title="Sign in with Microsoft"
          onPress={go}
          busy={busy}
          disabled={!ready}
          variant="light"
          style={{height: 58}}
        />
        <View style={s.siteRow}>
          <MicrosoftMark />
          <Text style={s.site} numberOfLines={1}>
            Secured by {config.siteUrl.replace(/^https:\/\//, '')}
          </Text>
        </View>
      </View>
    </View>
  );
}

function MicrosoftMark() {
  const c = ['#F25022', '#7FBA00', '#00A4EF', '#FFB900'];
  return (
    <View
      style={{
        width: 12,
        height: 12,
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 1,
      }}>
      {c.map(k => (
        <View key={k} style={{width: 5.5, height: 5.5, backgroundColor: k}} />
      ))}
    </View>
  );
}

/** A quiet city skyline behind the content, drawn in two tones of navy. */
function Skyline({width}: {width: number}) {
  const h = 260;
  return (
    <View
      style={[StyleSheet.absoluteFill, {justifyContent: 'flex-end'}]}
      pointerEvents="none">
      <Svg
        width={width}
        height={h}
        viewBox="0 0 400 260"
        preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.navy} stopOpacity="0" />
            <Stop offset="1" stopColor={colors.navy} stopOpacity="0.6" />
          </LinearGradient>
        </Defs>
        <Path
          d="M0 260V150h30v-30h24v40h20V90h34v70h16v-50h28v-30h10v30h20v80h22V70h40v90h18v-40h30v60h24V110h26v50h18V130h20v130z"
          fill="#183656"
        />
        <Path
          d="M0 260V200h40v-30h30v40h36v-20h30v-40h26v60h40v-30h34v50h30v-60h40v40h30v-20h34v-30h30v90z"
          fill="#1F4166"
        />
        <Rect x="0" y="0" width="400" height="260" fill="url(#fade)" />
      </Svg>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: {flex: 1, backgroundColor: colors.navy},
  content: {flex: 1, paddingHorizontal: 28},
  brand: {flexDirection: 'row', alignItems: 'center', gap: 12},
  badge: {
    backgroundColor: colors.signal,
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  badgeText: {
    color: colors.navy,
    fontWeight: '900',
    fontSize: 15,
    letterSpacing: 0.5,
  },
  brandText: {color: '#FFFFFF', fontSize: 16, fontWeight: '600', opacity: 0.9},
  headline: {
    color: '#FFFFFF',
    fontSize: 42,
    lineHeight: 48,
    fontWeight: '800',
    letterSpacing: -1.2,
  },
  lead: {color: '#B9C6D6', fontSize: 17, lineHeight: 25, marginTop: 16},
  promise: {flexDirection: 'row', alignItems: 'center', gap: 14},
  promiseIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.07)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  promiseText: {color: '#E6ECF3', fontSize: 15, flex: 1, lineHeight: 21},
  note: {color: '#FFD8D2', fontSize: 14, lineHeight: 20, marginBottom: 12},
  siteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 14,
  },
  site: {color: '#8FA3BA', fontSize: 12},
});
