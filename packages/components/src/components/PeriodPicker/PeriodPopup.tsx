import { FieldPopup } from '../../utils/FieldPopup'
import type { FieldPopupState } from '../../utils/useFieldPopup'
import { useRoomFor } from '../../utils/useRoomFor'
import { PeriodCalendar, type PeriodCalendarProps } from './PeriodCalendar'

/** Two months and the room around them, with 8px to both sides of the window */
const TWO = 512 + 2 * 8

interface PeriodPopupProps extends Omit<PeriodCalendarProps, 'two'> {
  popup: FieldPopupState
  id: string
  label: string
  className?: string
}

/** The calendar under a field, with as many months as there is room for */
export function PeriodPopup({
  popup,
  id,
  label,
  className,
  ...props
}: PeriodPopupProps) {
  const two = useRoomFor(TWO)

  return (
    <FieldPopup
      className={className}
      id={id}
      label={label}
      popup={popup}
      width={two ? 512 : 256}
    >
      <PeriodCalendar key={popup.count} {...props} two={two} />
    </FieldPopup>
  )
}
