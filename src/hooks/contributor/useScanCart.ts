import type { User } from '@supabase/supabase-js';
import { useCallback, useState } from 'react';
import { Alert } from 'react-native';

import type { CartItem } from '../../components/contributor/CartView';
import type { ManualItem } from '../../components/contributor/ManualItemEntryModal';
import { BillableApiLimitError, shouldNotifyBillableApiError } from '../../lib/googleApiCostGuard';
import { supabase } from '../../lib/supabase';
import type { ContributorScannedItem, ContributorScanPhoto } from '../../types/contributor';
import type { ContributorScreen } from './useContributorTour';

interface UseScanCartOptions {
  deviceId: string | null;
  isGuest: boolean;
  onScreenChange: (screen: ContributorScreen) => void;
  onSignInRequired: () => void;
  t: (key: string) => string;
  user: User | null;
}

export function useScanCart({
  deviceId,
  isGuest,
  onScreenChange,
  onSignInRequired,
  t,
  user,
}: UseScanCartOptions) {
  const [isScanning, setIsScanning] = useState(false);
  const [scannedItem, setScannedItem] = useState<ContributorScannedItem | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [isManualModalOpen, setManualModalOpen] = useState(false);
  const [isSavingItem, setIsSavingItem] = useState(false);

  const startScanning = useCallback(() => {
    if (isGuest || !user) {
      onSignInRequired();
      return;
    }
    setIsScanning(true);
  }, [isGuest, onSignInRequired, user]);

  const analyzeImage = useCallback(async (base64: string, uri: string) => {
    try {
      const result = await import('../../lib/vision').then((module) => module.analyzeImage(base64));
      setScannedItem({
        imageUri: uri,
        labels: result.labels,
        material: result.material,
        points: result.points,
        co2: result.co2 ? `${result.co2}kg` : '0kg',
        co2Value: result.co2,
        name: result.name,
        recyclable: result.recyclable,
      });
      onScreenChange('result');
    } catch (error) {
      console.error('Analysis failed:', error);
      if (error instanceof BillableApiLimitError) {
        if (shouldNotifyBillableApiError(error)) {
          Alert.alert('Google API cost protection', error.message);
        }
      } else {
        Alert.alert(t('actions.error'), t('messages.failAnalyze'));
      }
    }
  }, [onScreenChange, t]);

  const handleScan = useCallback((photo: ContributorScanPhoto) => {
    setIsScanning(false);
    if (photo.base64) {
      void analyzeImage(photo.base64, photo.uri);
    }
  }, [analyzeImage]);

  const cancelScanResult = useCallback(() => {
    setScannedItem(null);
    onScreenChange('home');
  }, [onScreenChange]);

  const handleAddToCart = useCallback(async () => {
    if (!scannedItem?.recyclable) return;
    if (isGuest || !user) {
      onSignInRequired();
      return;
    }

    const newItem: CartItem = {
      id: Date.now().toString(),
      name: scannedItem.name,
      imageUri: scannedItem.imageUri,
      quantity: 1,
      points: scannedItem.points,
      material: scannedItem.material,
      co2: scannedItem.co2Value || 0,
    };
    setCart((currentCart) => [...currentCart, newItem]);

    if (deviceId) {
      setIsSavingItem(true);
      try {
        let publicImageUri = scannedItem.imageUri;

        try {
          const fileName = `${deviceId}/${Date.now()}.jpg`;
          const response = await fetch(scannedItem.imageUri);
          const arrayBuffer = await response.arrayBuffer();
          const { error: uploadError } = await supabase.storage
            .from('scanned_images')
            .upload(fileName, arrayBuffer, {
              contentType: 'image/jpeg',
              upsert: false,
            });

          if (uploadError) {
            console.log('Upload error (using local URI fallback):', uploadError);
          } else {
            const { data } = supabase.storage.from('scanned_images').getPublicUrl(fileName);
            publicImageUri = data.publicUrl;
          }
        } catch (uploadError) {
          console.log('Image upload failed completely, using local:', uploadError);
        }

        const { error } = await supabase.from('scanned_items').insert({
          contributor_id: deviceId,
          name: scannedItem.name,
          material: scannedItem.material,
          points: scannedItem.points,
          image_uri: publicImageUri,
          co2_saved: scannedItem.co2Value || 0,
        });

        if (error) {
          console.error('Supabase insert error:', error);
          Alert.alert('Error', 'Failed to save item to database.');
          return;
        }
      } catch (error) {
        console.error('Supabase error:', error);
        Alert.alert('Error', 'Failed to connect to database.');
        return;
      } finally {
        setIsSavingItem(false);
      }
    }

    setShowSuccessModal(true);
  }, [deviceId, isGuest, onSignInRequired, scannedItem, user]);

  const handleManualAdd = useCallback(async (manualItem: ManualItem) => {
    if (isGuest || !user || !deviceId) {
      onSignInRequired();
      return;
    }
    if (!manualItem.recyclable) return;

    setIsSavingItem(true);
    try {
      const newItem: CartItem = {
        id: Date.now().toString(),
        name: manualItem.name,
        imageUri: manualItem.imageUri,
        quantity: 1,
        points: manualItem.points,
        material: manualItem.material,
        co2: manualItem.co2,
      };
      setCart((currentCart) => [...currentCart, newItem]);

      const { error } = await supabase.from('scanned_items').insert({
        contributor_id: deviceId,
        name: manualItem.name,
        material: manualItem.material,
        points: manualItem.points,
        image_uri: manualItem.imageUri,
        co2_saved: manualItem.co2,
      });

      if (error) throw error;
      setShowSuccessModal(true);
    } catch (error) {
      console.error('Manual add error:', error);
      Alert.alert('Error', 'Failed to save manual item.');
    } finally {
      setIsSavingItem(false);
    }
  }, [deviceId, isGuest, onSignInRequired, user]);

  const updateCartQuantity = useCallback((id: string, delta: number) => {
    setCart((currentCart) => currentCart
      .map((item) => item.id === id
        ? { ...item, quantity: Math.max(0, item.quantity + delta) }
        : item)
      .filter((item) => item.quantity > 0));
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  return {
    cancelScanResult,
    cart,
    clearCart,
    handleAddToCart,
    handleManualAdd,
    handleScan,
    isManualModalOpen,
    isSavingItem,
    isScanning,
    scannedItem,
    setIsScanning,
    setManualModalOpen,
    setShowSuccessModal,
    showSuccessModal,
    startScanning,
    updateCartQuantity,
  };
}
