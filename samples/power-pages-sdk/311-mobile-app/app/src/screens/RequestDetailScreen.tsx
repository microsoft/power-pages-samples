import React, {useCallback, useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {
  URGENCY,
  categoryName,
  explain,
  formatDate,
  getPhoto,
  getRequest,
  typeName,
  type ServiceRequest,
  type StatusUpdate,
} from '../services/api';
import {
  Card,
  ErrorNote,
  Icon,
  STAGES,
  StatusChip,
  categoryTheme,
  colors,
  readAloud,
  stageLabel,
  statusTheme,
  type,
  type IconName,
} from '../ui';

const HERO = 280;

export function RequestDetailScreen({
  id,
  onBack,
}: {
  id: string;
  onBack: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<{
    request: ServiceRequest;
    updates: StatusUpdate[];
    preview?: string;
  }>();
  const [fullPhoto, setFullPhoto] = useState<string>();
  const [fullFailed, setFullFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [solid, setSolid] = useState(false);
  const [error, setError] = useState<string>();

  const load = useCallback(async () => {
    setError(undefined);
    try {
      setData(await getRequest(id));
    } catch (e) {
      setError(explain(e));
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  // The list query only carries a small preview; the full photo is fetched once, separately.
  const hasPhoto = !!data?.preview;
  useEffect(() => {
    if (!hasPhoto) {
      return;
    }
    let live = true;
    getPhoto(id).then(
      uri => live && setFullPhoto(uri),
      () => live && setFullFailed(true),
    );
    return () => {
      live = false;
    };
  }, [id, hasPhoto]);

  const backButton = (
    <Pressable
      onPress={onBack}
      accessibilityRole="button"
      accessibilityLabel="Back"
      hitSlop={8}
      style={[s.back, solid && s.backLight, {top: insets.top + 10}]}>
      <Icon
        name="back"
        size={20}
        color={solid ? colors.navy : '#fff'}
        stroke={2.4}
      />
    </Pressable>
  );

  if (!data) {
    return (
      <View style={[s.wrap, {paddingTop: insets.top + 70}]}>
        <StatusBar
          barStyle="dark-content"
          backgroundColor="transparent"
          translucent
        />
        {error ? (
          <View style={{padding: 20}}>
            <ErrorNote text={error} onRetry={load} />
          </View>
        ) : (
          <ActivityIndicator color={colors.navy} />
        )}
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={8}
          style={[s.back, s.backLight, {top: insets.top + 10}]}>
          <Icon name="back" size={20} color={colors.navy} stroke={2.4} />
        </Pressable>
      </View>
    );
  }

  const {request: r, updates, preview} = data;
  const theme = categoryTheme(categoryName(r), typeName(r));
  const status = statusTheme(r.spa311_status);
  const urgency = URGENCY.find(u => u.value === r.spa311_urgency)?.label;
  const heroHeight = (preview ? HERO : 190) + insets.top;

  return (
    <View style={s.wrap}>
      <StatusBar
        barStyle={solid ? 'dark-content' : 'light-content'}
        backgroundColor="transparent"
        translucent
      />
      <ScrollView
        scrollEventThrottle={32}
        onScroll={e =>
          setSolid(e.nativeEvent.contentOffset.y > heroHeight - insets.top - 70)
        }
        contentContainerStyle={{paddingBottom: insets.bottom + 32}}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            progressViewOffset={insets.top + 40}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
          />
        }>
        {preview ? (
          <View style={{height: heroHeight}}>
            <Image
              source={{uri: fullPhoto ?? preview}}
              accessible
              accessibilityRole="image"
              accessibilityLabel="Your photo"
              // The small preview is softened until the full photo arrives.
              blurRadius={fullPhoto || fullFailed ? 0 : 12}
              style={StyleSheet.absoluteFill}
            />
            <View style={s.shade} />
          </View>
        ) : (
          <View
            style={[
              s.banner,
              {height: heroHeight, backgroundColor: colors.navy},
            ]}>
            <View style={[s.bannerIcon, {backgroundColor: theme.tint}]}>
              <Icon name={theme.icon} size={40} color="#fff" />
            </View>
          </View>
        )}

        <View style={s.sheet}>
          <View style={s.titleRow}>
            <Text style={[type.label, {flex: 1}]}>
              {r.spa311_requestnumber ?? 'Request'}
            </Text>
            <StatusChip code={r.spa311_status} />
          </View>
          <Text accessibilityRole="header" style={[type.title, {marginTop: 8}]}>
            {typeName(r)}
          </Text>
          {categoryName(r) ? (
            <Text style={[type.muted, {fontSize: 15, marginTop: 2}]}>
              {categoryName(r)}
            </Text>
          ) : null}

          <Card style={s.tracker}>
            <View
              accessible
              accessibilityLabel={stageLabel(status.stage)}
              style={s.trackRow}>
              {STAGES.map((st, i) => {
                const done = i <= status.stage;
                return (
                  <View key={st.title} style={s.trackCol}>
                    {i > 0 ? (
                      <View
                        style={[
                          s.trackBar,
                          s.trackLeft,
                          {backgroundColor: done ? status.tint : colors.line},
                        ]}
                      />
                    ) : null}
                    {i < STAGES.length - 1 ? (
                      <View
                        style={[
                          s.trackBar,
                          s.trackRight,
                          {
                            backgroundColor:
                              i < status.stage ? status.tint : colors.line,
                          },
                        ]}
                      />
                    ) : null}
                    <View
                      style={[
                        s.trackDot,
                        done && {
                          backgroundColor: status.tint,
                          borderColor: status.tint,
                        },
                      ]}>
                      {done ? (
                        <Icon name="check" size={13} color="#fff" stroke={3} />
                      ) : null}
                    </View>
                    <Text style={[s.trackLabel, done && {color: colors.ink}]}>
                      {st.title}
                    </Text>
                  </View>
                );
              })}
            </View>
            <View style={[s.now, {backgroundColor: status.soft}]}>
              <Text style={[s.nowText, {color: status.tint}]}>
                {STAGES[status.stage].text}
              </Text>
            </View>
          </Card>

          <Card style={{marginTop: 14, paddingVertical: 6}}>
            <Info icon="pin" label="Location" value={r.spa311_address} />
            <Info
              icon="calendar"
              label="Reported"
              value={formatDate(r.createdon)}
            />
            <Info icon="flag" label="Urgency" value={urgency} />
            <Info icon="tag" label="Category" value={categoryName(r)} last />
          </Card>

          {r.spa311_description ? (
            <>
              <Text accessibilityRole="header" style={[type.label, s.section]}>
                What you reported
              </Text>
              <Card>
                <Text style={type.body}>{r.spa311_description}</Text>
              </Card>
            </>
          ) : null}

          <Text accessibilityRole="header" style={[type.label, s.section]}>
            Updates from the city
          </Text>
          {updates.length === 0 ? (
            <Card style={s.emptyUpdates}>
              <Icon name="chat" size={22} color={colors.faint} />
              <Text style={[type.muted, {flex: 1, fontSize: 14}]}>
                No updates yet. You will see notes from the team here as work
                moves along.
              </Text>
            </Card>
          ) : (
            <Card>
              {updates.map((u, i) => (
                <View
                  key={u.spa311_statusupdateid}
                  accessible
                  accessibilityLabel={readAloud(
                    u.spa311_name ?? 'Update',
                    formatDate(u.spa311_updatedate ?? u.createdon),
                    u.spa311_note,
                  )}
                  style={s.update}>
                  <View style={s.rail}>
                    <View
                      style={[
                        s.railDot,
                        i === 0 && {backgroundColor: status.tint},
                      ]}
                    />
                    {i < updates.length - 1 ? (
                      <View style={s.railLine} />
                    ) : null}
                  </View>
                  <View
                    style={{
                      flex: 1,
                      paddingBottom: i < updates.length - 1 ? 18 : 0,
                    }}>
                    <Text style={type.heading}>
                      {u.spa311_name ?? 'Update'}
                    </Text>
                    <Text style={[type.muted, {marginTop: 2}]}>
                      {formatDate(u.spa311_updatedate ?? u.createdon)}
                    </Text>
                    {u.spa311_note ? (
                      <Text style={[type.body, {marginTop: 6}]}>
                        {u.spa311_note}
                      </Text>
                    ) : null}
                  </View>
                </View>
              ))}
            </Card>
          )}
          <ErrorNote text={error} />
        </View>
      </ScrollView>
      {solid ? (
        <View
          style={[s.header, {paddingTop: insets.top, height: insets.top + 62}]}>
          <Text style={type.heading} numberOfLines={1}>
            {typeName(r)}
          </Text>
        </View>
      ) : null}
      {backButton}
    </View>
  );
}

function Info({
  icon,
  label,
  value,
  last,
}: {
  icon: IconName;
  label: string;
  value?: string;
  last?: boolean;
}) {
  if (!value) {
    return null;
  }
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}`}
      style={[s.info, !last && s.infoLine]}>
      <View style={s.infoIcon}>
        <Icon name={icon} size={18} color={colors.navy} />
      </View>
      <View style={{flex: 1}}>
        <Text style={type.muted}>{label}</Text>
        <Text style={[type.body, {fontWeight: '600'}]}>{value}</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: {flex: 1, backgroundColor: colors.bg},
  back: {
    position: 'absolute',
    left: 16,
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(15,39,66,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backLight: {backgroundColor: colors.card},
  shade: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15,39,66,0.18)',
  },
  banner: {alignItems: 'center', justifyContent: 'center'},
  bannerIcon: {
    width: 80,
    height: 80,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 24,
  },
  sheet: {
    marginTop: -28,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: colors.bg,
    paddingHorizontal: 20,
    paddingTop: 24,
  },
  titleRow: {flexDirection: 'row', alignItems: 'center'},
  tracker: {marginTop: 20, paddingVertical: 18},
  trackRow: {flexDirection: 'row'},
  trackCol: {flex: 1, alignItems: 'center'},
  trackDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.line,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackBar: {position: 'absolute', top: 10.5, height: 3},
  trackLeft: {left: 0, right: '50%', marginRight: 16},
  trackRight: {left: '50%', right: 0, marginLeft: 16},
  trackLabel: {
    marginTop: 10,
    fontSize: 12,
    fontWeight: '700',
    color: colors.faint,
    textAlign: 'center',
  },
  header: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    backgroundColor: colors.bg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    justifyContent: 'center',
    paddingLeft: 70,
    paddingRight: 20,
  },
  now: {
    marginTop: 16,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  nowText: {fontSize: 14, fontWeight: '600', textAlign: 'center'},
  info: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 12,
  },
  infoLine: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  infoIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#EEF1F5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  section: {marginTop: 26, marginBottom: 10},
  emptyUpdates: {flexDirection: 'row', alignItems: 'center', gap: 12},
  update: {flexDirection: 'row', gap: 14},
  rail: {alignItems: 'center', width: 12, paddingTop: 5},
  railDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.faint,
  },
  railLine: {flex: 1, width: 2, backgroundColor: colors.line, marginTop: 4},
});
