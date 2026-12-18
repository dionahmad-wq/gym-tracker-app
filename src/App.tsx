import { useEffect } from 'react';
import { AppShell } from './components/AppShell';
import { flushSave, useStore } from './store/useStore';
import { useRoute } from './lib/router';
import { TodayView } from './views/today/TodayView';
import { TrainingView } from './views/training/TrainingView';
import { WorkoutView } from './views/training/WorkoutView';
import { PlansView } from './views/plans/PlansView';
import { NutritionView } from './views/nutrition/NutritionView';
import { ProfileView } from './views/profile/ProfileView';

export default function App() {
  const ready = useStore((s) => s.ready);
  const init = useStore((s) => s.init);
  const route = useRoute();

  useEffect(() => {
    void init();
    const onHide = () => void flushSave();
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.removeEventListener('pagehide', onHide);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [init]);

  if (!ready) {
    return <div className="flex min-h-dvh items-center justify-center text-sm text-muted">Daten werden geladen …</div>;
  }

  const [section, ...rest] = route;
  let view;
  switch (section) {
    case 'training':
      view = <TrainingView path={rest} />;
      break;
    case 'workout':
      view = <WorkoutView />;
      break;
    case 'plaene':
      view = <PlansView path={rest} />;
      break;
    case 'ernaehrung':
      view = <NutritionView path={rest} />;
      break;
    case 'profil':
      view = <ProfileView path={rest} />;
      break;
    default:
      view = <TodayView />;
  }
  return <AppShell>{view}</AppShell>;
}
