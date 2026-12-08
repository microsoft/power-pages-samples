import React, {useCallback, useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Linking,
  Pressable,
  RefreshControl,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {config} from '../config';
import {
  categoryName,
  explain,
  formatDate,
  isNotRecognised,
  listMyRequests,
  myContactId,
  typeName,
  type ServiceRequest,
} from '../services/api';
import type {SignedInUser} from '../services/auth';
import {
  Button,
  ErrorNote,
  Icon,
  IconTile,
  StageBar,
  StatusChip,
  categoryTheme,
  colors,
  readAloud,
  statusTheme,
  type,
} from '../ui';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export function RequestsScreen({
  user,
  onOpen,
  onNew,
  onSignOut,
}: {
  user: SignedInUser;
  onOpen: (id: string) => void;
  onNew: () => void;
  onSignOut: () => void;
}) {
  const [items, setItems] = useState<ServiceRequest[]>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const [needsSetup, setNeedsSetup] = useState(false);
  const insets = useSafeAreaInsets();

  const load = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    try {
      // Check first, so a person the site doesn't know yet isn't left filling in a report that can't be sent.
      await myContactId();
      setNeedsSetup(false);
      setItems(await listMyRequests());
    } catch (e) {
      if (isNotRecognised(e)) {
        setNeedsSetup(true);
      } else {
        setError(explain(e));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const fullName = user.name ?? user.email ?? '';
  const first = fullName.split(/[\s@]/)[0];
  const initials =
    fullName
      .replace(/\(.*\)/, '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map(w => w[0]?.toUpperCase())
      .join('') || '?';

  const counts = [0, 0, 0];
  for (const r of items ?? []) {
    const st = statusTheme(r.spa311_status).stage;
    counts[st === 3 ? 2 : st === 2 ? 1 : 0]++;
  }

  function confirmSignOut() {
    Alert.alert('Sign out?', fullName, [
      {text: 'Cancel', style: 'cancel'},
      {text: 'Sign out', style: 'destructive', onPress: onSignOut},
    ]);
  }

  const hero = (
    <View style={[s.hero, {paddingTop: insets.top + 16}]}>
      <View style={s.heroTop}>
        <View style={s.brand}>
          <View style={s.badge}>
            <Text style={s.badgeText}>311</Text>
          </View>
          <Text style={s.brandText}>City Services</Text>
        </View>
        <Pressable
          onPress={confirmSignOut}
          accessibilityRole="button"
          accessibilityLabel="Account and sign out"
          style={s.avatar}>
          <Text style={s.avatarText}>{initials}</Text>
        </Pressable>
      </View>
      <Text accessibilityRole="header" style={s.hello}>
        {greeting()}
        {first ? `, ${first}` : ''}
      </Text>
      <Text style={s.helloSub}>
        Thanks for looking after your neighbourhood.
      </Text>
      <View style={s.stats}>
        {[
          {n: counts[0], label: 'Received', tint: '#9CC0EA'},
          {n: counts[1], label: 'In progress', tint: colors.signal},
          {n: counts[2], label: 'Fixed', tint: '#7FD1A4'},
        ].map(x => (
          <View
            key={x.label}
            accessible
            accessibilityLabel={items ? `${x.label}: ${x.n}` : x.label}
            style={s.stat}>
            <Text style={s.statN}>{items ? x.n : '–'}</Text>
            <View style={{flexDirection: 'row', alignItems: 'center', gap: 6}}>
              <View style={[s.statDot, {backgroundColor: x.tint}]} />
              <Text style={s.statLabel}>{x.label}</Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );

  return (
    <View style={s.wrap}>
      <StatusBar
        barStyle="light-content"
        backgroundColor="transparent"
        translucent
      />
      <FlatList
        data={items ?? []}
        keyExtractor={r => r.spa311_servicerequestid}
        contentContainerStyle={{paddingBottom: 120}}
        refreshControl={
          <RefreshControl
            refreshing={loading && !!items}
            onRefresh={load}
            progressViewOffset={insets.top + 8}
          />
        }
        ListHeaderComponent={
          <>
            {hero}
            <View style={{paddingHorizontal: 20}}>
              <ErrorNote text={error} />
              {items && items.length > 0 ? (
                <Text
                  accessibilityRole="header"
                  style={[type.label, {marginTop: 24, marginBottom: 12}]}>
                  Your reports
                </Text>
              ) : null}
            </View>
          </>
        }
        ListEmptyComponent={
          needsSetup ? (
            <View style={s.empty}>
              <View style={s.emptyIcon}>
                <Icon name="home" size={30} color={colors.navy} />
              </View>
              <Text
                accessibilityRole="header"
                style={[type.title, {fontSize: 22, textAlign: 'center'}]}>
                One more step
              </Text>
              <Text
                style={[
                  type.muted,
                  {marginTop: 8, textAlign: 'center', fontSize: 15},
                ]}>
                Sign in to the City Services website once to set up your
                account. Then come back here and tap Try again.
              </Text>
              <View style={s.setupActions}>
                <Button
                  title="Open the website"
                  onPress={() => Linking.openURL(config.siteUrl)}
                />
                <Button
                  title="Try again"
                  variant="quiet"
                  busy={loading}
                  onPress={load}
                />
              </View>
              <Text style={[type.muted, s.account]} numberOfLines={1}>
                Signed in as {user.email ?? fullName}
              </Text>
              <Pressable
                onPress={onSignOut}
                accessibilityRole="button"
                hitSlop={8}
                style={s.switch}>
                <Text style={s.switchText}>Use a different account</Text>
              </Pressable>
            </View>
          ) : !items ? (
            !error ? (
              <ActivityIndicator style={{marginTop: 48}} color={colors.navy} />
            ) : null
          ) : (
            <View style={s.empty}>
              <View style={s.emptyIcon}>
                <Icon name="pin" size={30} color={colors.navy} />
              </View>
              <Text
                accessibilityRole="header"
                style={[type.title, {fontSize: 22, textAlign: 'center'}]}>
                Spotted something?
              </Text>
              <Text
                style={[
                  type.muted,
                  {marginTop: 8, textAlign: 'center', fontSize: 15},
                ]}>
                Report a pothole, a broken light or a missed pickup. You can
                follow it here until it is fixed.
              </Text>
            </View>
          )
        }
        ItemSeparatorComponent={() => <View style={{height: 12}} />}
        renderItem={({item}) => {
          const cat = categoryTheme(categoryName(item), typeName(item));
          return (
            <Pressable
              onPress={() => onOpen(item.spa311_servicerequestid)}
              accessibilityRole="button"
              accessibilityLabel={readAloud(
                typeName(item),
                statusTheme(item.spa311_status).label,
                item.spa311_address,
                item.createdon && `Reported ${formatDate(item.createdon)}`,
              )}
              style={({pressed}) => [
                s.card,
                pressed && {transform: [{scale: 0.985}]},
              ]}>
              <View style={s.cardTop}>
                <IconTile theme={cat} />
                <View style={{flex: 1}}>
                  <Text style={type.heading} numberOfLines={1}>
                    {typeName(item)}
                  </Text>
                  {item.spa311_address ? (
                    <View style={s.addr}>
                      <Icon name="pin" size={13} color={colors.muted} />
                      <Text style={[type.muted, {flex: 1}]} numberOfLines={1}>
                        {item.spa311_address}
                      </Text>
                    </View>
                  ) : null}
                </View>
                <Icon name="next" size={18} color={colors.faint} />
              </View>
              <View style={s.cardBottom}>
                <StatusChip code={item.spa311_status} />
                <Text style={s.meta}>
                  {item.spa311_requestnumber
                    ? `${item.spa311_requestnumber} · `
                    : ''}
                  {formatDate(item.createdon)}
                </Text>
              </View>
              <StageBar code={item.spa311_status} />
            </Pressable>
          );
        }}
      />
      {needsSetup ? null : (
        <View
          style={[s.fabWrap, {paddingBottom: insets.bottom + 16}]}
          pointerEvents="box-none">
          <Button
            title="Report a problem"
            icon="plus"
            onPress={onNew}
            style={s.fab}
          />
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: {flex: 1, backgroundColor: colors.bg},
  hero: {
    backgroundColor: colors.navy,
    paddingHorizontal: 20,
    paddingBottom: 24,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  brand: {flexDirection: 'row', alignItems: 'center', gap: 10},
  badge: {
    backgroundColor: colors.signal,
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  badgeText: {
    color: colors.navy,
    fontWeight: '900',
    fontSize: 13,
    letterSpacing: 0.4,
  },
  brandText: {color: '#FFFFFF', fontSize: 15, fontWeight: '600', opacity: 0.9},
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.navySoft,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {color: '#FFFFFF', fontWeight: '700', fontSize: 14},
  hello: {
    color: '#FFFFFF',
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.7,
    marginTop: 28,
  },
  helloSub: {color: '#B9C6D6', fontSize: 15, marginTop: 6},
  stats: {
    flexDirection: 'row',
    marginTop: 24,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: 18,
    paddingVertical: 14,
  },
  stat: {flex: 1, alignItems: 'center', gap: 4},
  statN: {color: '#FFFFFF', fontSize: 26, fontWeight: '800'},
  statDot: {width: 7, height: 7, borderRadius: 4},
  statLabel: {color: '#B9C6D6', fontSize: 12, fontWeight: '600'},
  card: {
    marginHorizontal: 20,
    backgroundColor: colors.card,
    borderRadius: 20,
    padding: 16,
    gap: 14,
    shadowColor: '#0F2742',
    shadowOpacity: 0.06,
    shadowRadius: 14,
    shadowOffset: {width: 0, height: 4},
    elevation: 2,
  },
  cardTop: {flexDirection: 'row', alignItems: 'center', gap: 14},
  addr: {flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3},
  cardBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  meta: {fontSize: 12, color: colors.faint, fontWeight: '500'},
  empty: {alignItems: 'center', paddingTop: 48, paddingHorizontal: 36},
  setupActions: {alignSelf: 'stretch', gap: 12, marginTop: 24},
  account: {marginTop: 22, textAlign: 'center', fontSize: 13},
  switch: {paddingVertical: 8, marginTop: 2},
  switchText: {color: colors.navy, fontSize: 15, fontWeight: '700'},
  emptyIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#E4E9F0',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  fabWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 20,
  },
  fab: {
    shadowColor: '#0F2742',
    shadowOpacity: 0.3,
    shadowRadius: 16,
    shadowOffset: {width: 0, height: 8},
    elevation: 8,
  },
});
