import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';

import { ScanResultScreen } from '@features/food-scan';
import { FridgeScanGuidance } from '@widgets/fridge-scan-guidance';

export default function FoodScanRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const scanId = String(id ?? '');
  return (
    <View style={{ flex: 1 }}>
      <ScanResultScreen id={scanId} />
      <FridgeScanGuidance id={scanId} />
    </View>
  );
}
