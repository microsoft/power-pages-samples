import React, {useEffect, useState} from 'react';
import {ActivityIndicator, BackHandler, StatusBar, View} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {DoneScreen} from './src/screens/DoneScreen';
import {NewRequestScreen} from './src/screens/NewRequestScreen';
import {RequestDetailScreen} from './src/screens/RequestDetailScreen';
import {RequestsScreen} from './src/screens/RequestsScreen';
import {SignInScreen} from './src/screens/SignInScreen';
import {isNotRecognised, myContactId, resetSession} from './src/services/api';
import * as auth from './src/services/auth';
import {colors} from './src/ui';

type Screen =
  | {name: 'list'}
  | {name: 'new'}
  | {name: 'done'; id: string; number: string; title: string}
  | {name: 'detail'; id: string};

export default function App() {
  const [user, setUser] = useState<auth.SignedInUser | null>();
  const [notice, setNotice] = useState<string>();
  const [stack, setStack] = useState<Screen[]>([{name: 'list'}]);
  const screen = stack[stack.length - 1];
  const push = (s: Screen) => setStack(st => [...st, s]);
  const pop = () => setStack(st => (st.length > 1 ? st.slice(0, -1) : st));
  const home = () => setStack([{name: 'list'}]);

  useEffect(() => {
    auth.restoreSession().then(setUser, () => setUser(null));
    // Microsoft or the site stopped accepting the saved sign-in.
    return auth.onSessionEnded(() => {
      resetSession();
      setStack([{name: 'list'}]);
      setNotice('Your sign-in has expired. Please sign in again.');
      setUser(null);
    });
  }, []);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stack.length > 1) {
        if (screen.name === 'done') {
          home();
        } else {
          pop();
        }
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [stack.length, screen.name]);

  async function signIn() {
    setNotice(undefined);
    const u = await auth.signIn();
    // A different account may have signed in: nothing from the last one, including the
    // token the SDK keeps, may be used again.
    resetSession();
    try {
      // Confirms the site accepts this account before showing anything.
      await myContactId();
    } catch (e) {
      // Someone the site doesn't know yet stays signed in, so the list can show the
      // one-time setup step. Anything else is shown on the sign-in screen.
      if (!isNotRecognised(e)) {
        await auth.discardSession();
        resetSession();
        throw e;
      }
    }
    home();
    setUser(u);
  }

  async function signOut() {
    resetSession();
    setUser(null);
    home();
    await auth.signOut();
  }

  let body: React.ReactNode;
  if (user === undefined) {
    body = <ActivityIndicator style={{flex: 1}} color={colors.navy} />;
  } else if (!user) {
    body = <SignInScreen onSignIn={signIn} notice={notice} />;
  } else if (screen.name === 'new') {
    body = (
      <NewRequestScreen
        onBack={pop}
        onDone={created =>
          setStack([{name: 'list'}, {name: 'done', ...created}])
        }
      />
    );
  } else if (screen.name === 'done') {
    body = (
      <DoneScreen
        number={screen.number}
        title={screen.title}
        onView={() =>
          setStack([{name: 'list'}, {name: 'detail', id: screen.id}])
        }
        onHome={home}
      />
    );
  } else if (screen.name === 'detail') {
    body = <RequestDetailScreen key={screen.id} id={screen.id} onBack={pop} />;
  } else {
    body = (
      <RequestsScreen
        user={user}
        onOpen={id => push({name: 'detail', id})}
        onNew={() => push({name: 'new'})}
        onSignOut={signOut}
      />
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar translucent backgroundColor="transparent" />
      <View style={{flex: 1, backgroundColor: colors.bg}}>{body}</View>
    </SafeAreaProvider>
  );
}
