// Game mode registry. Add new modes here once they are fully implemented;
// only registered modes are offered to hosts.
import type { GameMode } from '../../../shared/constants';
import type { QuestionFilter } from '../questions/repository';

export interface GameModeDefinition {
  id: GameMode;
  /** Adjust the question filter for this mode (e.g. restrict question types). */
  filter(base: QuestionFilter): QuestionFilter;
}

export const GAME_MODE_REGISTRY: Record<GameMode, GameModeDefinition> = {
  CLASSIC: {
    id: 'CLASSIC',
    filter: (base) => base,
  },
  TRUE_FALSE_CHALLENGE: {
    id: 'TRUE_FALSE_CHALLENGE',
    filter: (base) => ({ ...base, mode: 'TRUE_FALSE_CHALLENGE' }),
  },
};
