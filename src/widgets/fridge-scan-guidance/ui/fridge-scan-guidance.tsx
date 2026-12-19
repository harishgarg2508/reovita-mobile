import { useFoodScan } from '@entities/food-scan';
import { useRedesignTodaysChart } from '@features/dietary-chart';
import { FoodSuggestionDrawer } from '@features/profile-guidance-popup';
import { useMoreFridgeIdeas } from '@features/food-scan';

// The foods drawer on a fridge scan: the nutrition suggestions from the health profile, with buttons to update the scan's meal ideas and to add the foods to the diet.
export function FridgeScanGuidance({ id }: { id: string }) {
  const scan = useFoodScan(id);
  if (scan.data?.kind !== 'fridge') return null;
  return <FridgeGuidanceDrawer id={id} />;
}

function FridgeGuidanceDrawer({ id }: { id: string }) {
  const ideas = useMoreFridgeIdeas(id);
  const diet = useRedesignTodaysChart();
  return (
    <FoodSuggestionDrawer
      onUpdateIdeas={ideas.request}
      updatingIdeas={ideas.phase === 'working'}
      ideasFailed={ideas.phase === 'failed'}
      onRedesign={diet.redesign}
      redesigning={diet.working}
      redesignFailed={diet.failed}
      canRedesign={diet.ready}
      redesignLabel="Add to my diet"
    />
  );
}
