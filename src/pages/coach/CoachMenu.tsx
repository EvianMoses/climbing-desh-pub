import { Icon } from '../../ui/icons.tsx';
import { Menu } from '../../ui/Menu.tsx';
import { go } from '../../ui/route.ts';
import { useCoach } from './context.ts';

/** The side menu on the coaches' main pages. Managing coaches is for managers only (ADR-014). */
export function CoachMenu() {
  const { coach } = useCoach();
  return (
    <Menu name={coach.name}>
      {coach.manager && (
        <button type="button" className="menu-row" onClick={() => go({ page: 'coaches' })}>
          <Icon name="coaches" />
          ניהול מאמנים
        </button>
      )}
    </Menu>
  );
}
