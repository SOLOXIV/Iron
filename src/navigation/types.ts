import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { ProfilePublic } from '../types/database';
import type { PrayerRequest } from '../types/database';

export type AuthStackParamList = {
  SignIn: undefined;
  SignUp: undefined;
};

export type MainTabParamList = {
  Home: undefined;
  People: undefined;
  Create: undefined;
  Settings: undefined;
};

export type RootStackParamList = {
  Splash: undefined;
  Auth: undefined;
  Main: undefined;
};

export type MainStackParamList = {
  MainTabs: undefined;
  Inbox: undefined;
  PersonPray: { person: ProfilePublic };
  VoicePrayer: {
    person: ProfilePublic;
    request: PrayerRequest;
    prayerEventId: string;
  };
  AddPeople: undefined;
  PrayerRequestDetail: { requestId: string; ownerId: string };
  CreateFlock: undefined;
  JoinFlock: undefined;
  FlockDetail: { flockId: string };
};

export type AuthStackScreenProps<T extends keyof AuthStackParamList> = NativeStackScreenProps<
  AuthStackParamList,
  T
>;

export type MainTabScreenProps<T extends keyof MainTabParamList> = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, T>,
  NativeStackScreenProps<MainStackParamList>
>;

declare global {
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
    interface AuthParamList extends AuthStackParamList {}
  }
}
