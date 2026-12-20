import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { router } from 'expo-router';
import { apiMutate } from '@/api/client';
import { useAuth } from '@/app/AuthProvider';

Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldPlaySound: true, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true }) });

export function PushNotifications() {
  const auth = useAuth();

  useEffect(() => {
    const openNotification = (data: Record<string, unknown> | undefined) => {
      const payload = data?.payload && typeof data.payload === 'object' ? data.payload as Record<string, unknown> : data;
      const orderId = payload?.orderId;
      if (typeof orderId === 'string' && orderId.length > 0) router.push({ pathname: '/order/[id]', params: { id: orderId } });
      else router.push('/notifications');
    };
    const received = Notifications.addNotificationResponseReceivedListener((response) => {
      openNotification(response.notification.request.content.data as Record<string, unknown> | undefined);
    });
    const last = Notifications.getLastNotificationResponse();
    if (last) openNotification(last.notification.request.content.data as Record<string, unknown> | undefined);
    return () => received.remove();
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'android' || !auth.accessToken || !Device.isDevice) return;
    const accessToken = auth.accessToken;
    let cancelled = false;
    void (async () => {
      try {
        const projectId = Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId;
        if (!projectId) return;
        await Notifications.setNotificationChannelAsync('orders', { name: 'Order updates', importance: Notifications.AndroidImportance.DEFAULT, vibrationPattern: [0, 250, 250, 250], lightColor: '#256C3C' });
        const existing = await Notifications.getPermissionsAsync();
        const permission = existing.granted ? existing : await Notifications.requestPermissionsAsync();
        if (!permission.granted) return;
        const token = await Notifications.getExpoPushTokenAsync({ projectId });
        if (cancelled) return;
        const registration = await apiMutate<{ id: string }>('/api/v1/customer/devices', 'PUT', { token: token.data, platform: 'ANDROID' }, accessToken);
        if (!cancelled) await SecureStore.setItemAsync('localshop.customer.push-registration.v1', registration.id);
      } catch {
        // Push registration is best-effort; the in-app notification inbox remains available.
      }
    })();
    return () => { cancelled = true; };
  }, [auth.accessToken]);

  return null;
}
