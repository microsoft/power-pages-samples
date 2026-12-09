import React, {useEffect, useState} from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Image,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {launchCamera, launchImageLibrary} from 'react-native-image-picker';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {
  URGENCY,
  explain,
  listCategories,
  listServiceTypes,
  newDraftId,
  submitRequest,
  type Category,
  type NewRequest,
  type ServiceType,
} from '../services/api';
import {
  Button,
  ErrorNote,
  Icon,
  IconTile,
  TopBar,
  categoryTheme,
  colors,
  fieldLabel,
  readAloud,
  type,
} from '../ui';

type Photo = NonNullable<NewRequest['photo']> & {uri: string};

const URGENCY_TINT: Record<number, string> = {
  100000000: '#2E7D5B',
  100000001: '#B5620B',
  100000002: '#B42318',
};

export function NewRequestScreen({
  onBack,
  onDone,
}: {
  onBack: () => void;
  onDone: (created: {id: string; number: string; title: string}) => void;
}) {
  const insets = useSafeAreaInsets();
  const [categories, setCategories] = useState<Category[]>();
  const [category, setCategory] = useState<Category>();
  const [types, setTypes] = useState<ServiceType[]>();
  const [serviceType, setServiceType] = useState<ServiceType>();
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('');
  const [urgency, setUrgency] = useState(URGENCY[1].value);
  const [photo, setPhoto] = useState<Photo>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  // One id for this report, kept across retries, so sending again can never create a second one.
  const [draftId] = useState(newDraftId);
  // Bumped by "Try again" to re-run whichever list failed to load.
  const [attempt, setAttempt] = useState(0);
  const retry = () => setAttempt(n => n + 1);

  useEffect(() => {
    if (categories) {
      return;
    }
    let live = true;
    setError(undefined);
    listCategories().then(
      c => live && setCategories(c),
      e => live && setError(explain(e)),
    );
    return () => {
      live = false;
    };
  }, [categories, attempt]);

  useEffect(() => {
    if (!category) {
      return;
    }
    // Ignore a slow answer for a category the person has already left.
    let live = true;
    setTypes(undefined);
    setError(undefined);
    listServiceTypes(category.spa311_categoryid).then(
      t => live && setTypes(t),
      e => live && setError(explain(e)),
    );
    return () => {
      live = false;
    };
  }, [category, attempt]);

  async function pickPhoto(fromCamera: boolean) {
    const options = {
      mediaType: 'photo' as const,
      includeBase64: true,
      maxWidth: 1600,
      maxHeight: 1600,
      quality: 0.7 as const,
    };
    const r = fromCamera
      ? await launchCamera(options)
      : await launchImageLibrary(options);
    const a = r.assets?.[0];
    if (a?.base64 && a.uri) {
      setPhoto({uri: a.uri, base64: a.base64});
    } else if (r.errorMessage) {
      setError(r.errorMessage);
    }
  }

  async function submit() {
    if (!category || !serviceType) {
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      const created = await submitRequest(
        {
          categoryId: category.spa311_categoryid,
          serviceTypeId: serviceType.spa311_servicetypeid,
          description: description.trim(),
          address: address.trim(),
          urgency,
          photo: photo && {base64: photo.base64},
        },
        draftId,
      );
      onDone({...created, title: serviceType.spa311_name});
    } catch (e) {
      setError(explain(e));
    } finally {
      setBusy(false);
    }
  }

  const step = !category ? 1 : !serviceType ? 2 : 3;
  const back =
    step === 3
      ? () => setServiceType(undefined)
      : step === 2
      ? () => setCategory(undefined)
      : onBack;
  const theme = categoryTheme(category?.spa311_name);

  // Re-registered on each step so it runs before the app-level handler.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      back();
      return true;
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const frame = (
    title: string,
    subtitle: string,
    body: React.ReactNode,
    footer?: React.ReactNode,
  ) => (
    <View style={[s.wrap, {paddingTop: insets.top}]}>
      <StatusBar
        barStyle="dark-content"
        backgroundColor="transparent"
        translucent
      />
      <TopBar onBack={back} step={step} steps={3} />
      <View style={s.head}>
        <Text style={type.label}>Step {step} of 3</Text>
        <Text accessibilityRole="header" style={[type.title, {marginTop: 6}]}>
          {title}
        </Text>
        <Text style={[type.muted, {marginTop: 4, fontSize: 15}]}>
          {subtitle}
        </Text>
      </View>
      {body}
      {footer ? (
        <View style={[s.footer, {paddingBottom: insets.bottom + 16}]}>
          {footer}
        </View>
      ) : null}
    </View>
  );

  // Step 1: category tiles
  if (step === 1) {
    return frame(
      'What needs fixing?',
      'Pick the closest match. You can add details next.',
      !categories ? (
        error ? (
          <View style={s.pad}>
            <ErrorNote text={error} onRetry={retry} />
          </View>
        ) : (
          <ActivityIndicator style={{marginTop: 48}} color={colors.navy} />
        )
      ) : (
        <ScrollView contentContainerStyle={s.grid}>
          {categories.map((c, i) => {
            const t = categoryTheme(c.spa311_name);
            const wide =
              categories.length % 2 === 1 && i === categories.length - 1;
            return (
              <Pressable
                key={c.spa311_categoryid}
                onPress={() => setCategory(c)}
                accessibilityRole="button"
                accessibilityLabel={readAloud(
                  c.spa311_name,
                  c.spa311_description,
                )}
                style={({pressed}) => [
                  s.tile,
                  wide ? s.tileWide : s.tileHalf,
                  pressed && {transform: [{scale: 0.97}]},
                ]}>
                <IconTile theme={t} size={48} />
                <View style={wide ? {flex: 1} : undefined}>
                  <Text
                    style={[type.heading, {fontSize: 16}]}
                    numberOfLines={2}>
                    {c.spa311_name}
                  </Text>
                  {c.spa311_description ? (
                    <Text
                      style={[type.muted, {marginTop: 4}]}
                      numberOfLines={2}>
                      {c.spa311_description}
                    </Text>
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
      ),
    );
  }

  // Step 2: service type
  if (step === 2) {
    return frame(
      category!.spa311_name,
      'Which of these fits best?',
      !types ? (
        error ? (
          <View style={s.pad}>
            <ErrorNote text={error} onRetry={retry} />
          </View>
        ) : (
          <ActivityIndicator style={{marginTop: 48}} color={colors.navy} />
        )
      ) : (
        <ScrollView contentContainerStyle={s.list}>
          {types.map(t => (
            <Pressable
              key={t.spa311_servicetypeid}
              onPress={() => setServiceType(t)}
              accessibilityRole="button"
              accessibilityLabel={readAloud(
                t.spa311_name,
                t.spa311_description,
              )}
              style={({pressed}) => [
                s.row,
                pressed && {transform: [{scale: 0.985}]},
              ]}>
              <IconTile
                theme={categoryTheme(category!.spa311_name, t.spa311_name)}
                size={44}
              />
              <View style={{flex: 1}}>
                <Text style={type.heading}>{t.spa311_name}</Text>
                {t.spa311_description ? (
                  <Text style={[type.muted, {marginTop: 3}]} numberOfLines={2}>
                    {t.spa311_description}
                  </Text>
                ) : null}
              </View>
              <Icon name="next" size={18} color={colors.faint} />
            </Pressable>
          ))}
        </ScrollView>
      ),
    );
  }

  // Step 3: photo and details
  const ready = description.trim().length > 3 && address.trim().length > 2;
  return frame(
    serviceType!.spa311_name,
    'A photo and a clear location help crews fix it faster.',
    <ScrollView
      contentContainerStyle={[s.pad, {paddingBottom: 24}]}
      keyboardShouldPersistTaps="handled">
      {photo ? (
        <View>
          <Image
            source={{uri: photo.uri}}
            accessible
            accessibilityRole="image"
            accessibilityLabel="Your photo"
            style={s.photo}
          />
          <Pressable
            onPress={() => setPhoto(undefined)}
            accessibilityRole="button"
            accessibilityLabel="Remove photo"
            hitSlop={8}
            style={s.removePhoto}>
            <Icon name="close" size={18} color="#fff" />
          </Pressable>
        </View>
      ) : (
        <View style={s.photoBox}>
          <View style={[s.photoIcon, {backgroundColor: theme.soft}]}>
            <Icon name="camera" size={26} color={theme.tint} />
          </View>
          <Text style={[type.heading, {marginTop: 12}]}>Add a photo</Text>
          <Text style={[type.muted, {marginTop: 2}]}>
            Optional, but it really helps
          </Text>
          <View style={s.photoButtons}>
            <Button
              title="Camera"
              icon="camera"
              variant="quiet"
              onPress={() => pickPhoto(true)}
              style={s.photoBtn}
            />
            <Button
              title="Gallery"
              icon="image"
              variant="quiet"
              onPress={() => pickPhoto(false)}
              style={s.photoBtn}
            />
          </View>
        </View>
      )}

      <Text nativeID="where-label" style={[type.label, s.gap]}>
        Where is it?
      </Text>
      <View style={s.inputRow}>
        <Icon name="pin" size={20} color={colors.muted} />
        <TextInput
          {...fieldLabel('where-label', 'Where is it?')}
          style={s.inputInline}
          placeholder="Street address or nearest landmark"
          placeholderTextColor={colors.faint}
          value={address}
          onChangeText={setAddress}
        />
      </View>

      <Text nativeID="what-label" style={[type.label, s.gap]}>
        What did you see?
      </Text>
      <TextInput
        {...fieldLabel('what-label', 'What did you see?')}
        style={[s.input, {height: 110, textAlignVertical: 'top'}]}
        multiline
        placeholder="Describe the problem and anything the crew should know"
        placeholderTextColor={colors.faint}
        value={description}
        onChangeText={setDescription}
      />

      <Text style={[type.label, s.gap]}>How urgent is it?</Text>
      <View accessibilityRole="radiogroup" style={s.urgency}>
        {URGENCY.map(u => {
          const on = urgency === u.value;
          const tint = URGENCY_TINT[u.value];
          return (
            <Pressable
              key={u.value}
              onPress={() => setUrgency(u.value)}
              accessibilityRole="radio"
              accessibilityLabel={`${u.label} urgency`}
              accessibilityState={{checked: on}}
              style={[
                s.urgItem,
                on && {borderColor: tint, backgroundColor: '#fff'},
              ]}>
              <View style={[s.urgDot, {backgroundColor: tint}]} />
              <Text style={[s.urgText, on && {color: colors.ink}]}>
                {u.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <ErrorNote text={error} />
    </ScrollView>,
    <Button
      title="Send report"
      icon="check"
      onPress={submit}
      busy={busy}
      disabled={!ready}
    />,
  );
}

const s = StyleSheet.create({
  wrap: {flex: 1, backgroundColor: colors.bg},
  head: {paddingHorizontal: 20, paddingTop: 8, paddingBottom: 18},
  pad: {paddingHorizontal: 20},
  grid: {
    paddingHorizontal: 20,
    paddingBottom: 32,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },
  tile: {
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
  tileHalf: {width: '48.3%', minHeight: 168},
  tileWide: {width: '100%', flexDirection: 'row', alignItems: 'center'},
  list: {paddingHorizontal: 20, paddingBottom: 32, gap: 12},
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: colors.card,
    borderRadius: 20,
    padding: 16,
    shadowColor: '#0F2742',
    shadowOpacity: 0.06,
    shadowRadius: 14,
    shadowOffset: {width: 0, height: 4},
    elevation: 2,
  },
  photoBox: {
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: 20,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#CBD2DC',
    paddingVertical: 22,
    paddingHorizontal: 16,
  },
  photoIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoButtons: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
    alignSelf: 'stretch',
  },
  photoBtn: {flex: 1, height: 46, borderRadius: 14},
  photo: {width: '100%', height: 220, borderRadius: 20},
  removePhoto: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(15,39,66,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gap: {marginTop: 24, marginBottom: 8},
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 14,
  },
  inputInline: {flex: 1, fontSize: 15, color: colors.ink, paddingVertical: 14},
  input: {
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: colors.ink,
  },
  urgency: {flexDirection: 'row', gap: 10},
  urgItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: 'transparent',
    backgroundColor: '#E9ECF1',
  },
  urgDot: {width: 8, height: 8, borderRadius: 4},
  urgText: {fontSize: 15, fontWeight: '700', color: colors.muted},
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: colors.bg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
});
