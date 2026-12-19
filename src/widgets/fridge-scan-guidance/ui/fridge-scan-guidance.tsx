import { useFoodScan } from '@entities/food-scan';
import { FoodSuggestionDrawer } from '@features/profile-guidance-popup';
import { useMoreFridgeIdeas } from '@features/food-scan';

// The foods drawer on a fridge scan: the nutrition suggestions from the health profile, with a button to update the scan's meal ideas.
export function FridgeScanGuidance({ id }: { id: string }) {
  const scan = useFoodScan(id);
  if (scan.data?.kind !== 'fridge') return null;
  return <FridgeGuidanceDrawer id={id} />;
}

function FridgeGuidanceDrawer({ id }: { id: string }) {
  const ideas = useMoreFridgeIdeas(id);
  return (
    <FoodSuggestionDrawer
      onUpdateIdeas={ideas.request}
      updatingIdeas={ideas.phase === 'working'}
      ideasFailed={ideas.phase === 'failed'}
    />
  );
}
