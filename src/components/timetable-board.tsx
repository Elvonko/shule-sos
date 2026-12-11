import {
  TIMETABLE_DAYS,
  TIMETABLE_DAY_LABELS,
  type TimetableBoardPeriod,
  type TimetableSlotView,
} from "@/lib/timetable";

export function TimetableBoard({
  periods,
  slots,
  emptyLabel = "Free",
  canDelete = false,
  deleteAction,
}: {
  periods: TimetableBoardPeriod[];
  slots: TimetableSlotView[];
  emptyLabel?: string;
  canDelete?: boolean;
  deleteAction?: (formData: FormData) => Promise<void>;
}) {
  const byCell = new Map(slots.map((slot) => [`${slot.dayOfWeek}:${slot.periodId}`, slot]));

  return (
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y divide-slate-200">
        <thead className="bg-slate-50">
          <tr>
            <th className="th whitespace-nowrap">Period</th>
            {TIMETABLE_DAYS.map((day) => (
              <th key={day} className="th">
                {TIMETABLE_DAY_LABELS[day]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white">
          {periods.map((period) => (
            <tr key={period.id}>
              <td className="td whitespace-nowrap align-top">
                <p className="text-sm font-medium text-slate-900">{period.name}</p>
                <p className="mt-0.5 font-mono text-xs text-slate-500">
                  {period.startLabel}–{period.endLabel}
                </p>
              </td>
              {TIMETABLE_DAYS.map((day) => {
                const slot = byCell.get(`${day}:${period.id}`);
                return (
                  <td key={day} className="td min-w-32 align-top">
                    {slot ? (
                      <div className="space-y-1">
                        <p className="text-sm font-medium text-slate-900">{slot.primary}</p>
                        {slot.secondary ? (
                          <p className="text-xs text-slate-500">{slot.secondary}</p>
                        ) : null}
                        {slot.room ? (
                          <p className="text-xs text-slate-400">{slot.room}</p>
                        ) : null}
                        {canDelete && deleteAction ? (
                          <form action={deleteAction}>
                            <input type="hidden" name="slotId" value={slot.id} />
                            <button
                              className="text-xs font-medium text-red-600 hover:text-red-700"
                              type="submit"
                            >
                              Remove
                            </button>
                          </form>
                        ) : null}
                      </div>
                    ) : (
                      <span className="text-xs text-slate-300">{emptyLabel}</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
