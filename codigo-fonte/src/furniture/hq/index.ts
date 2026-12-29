import type { Builder } from '../builders'
import { BEDS } from './beds'
import { JOINERY } from './joinery'
import { KITCHEN } from './kitchen'
import { BATH } from './bath'
import { LIVING } from './living'
import { CORNER } from './corner'

export const HQ_BUILDERS: Record<string, Builder> = {
  ...BEDS,
  ...JOINERY,
  ...KITCHEN,
  ...BATH,
  ...LIVING,
  ...CORNER,
}
