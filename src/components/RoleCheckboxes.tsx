import { Checkbox } from '@/components/ui/checkbox';
import { STAFF_ROLES } from '@/lib/staffRoles';

export default function RoleCheckboxes({ value, onChange, idPrefix }: { value: string[]; onChange: (roles: string[]) => void; idPrefix: string }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
      {STAFF_ROLES.map((r) => {
        const id = `${idPrefix}-${r.value}`;
        const checked = value.includes(r.value);
        return (
          <label key={r.value} htmlFor={id} className="flex items-center gap-2 rounded-md border p-2 text-sm cursor-pointer hover:bg-muted/50">
            <Checkbox
              id={id}
              checked={checked}
              onCheckedChange={(c) => onChange(c ? [...value, r.value] : value.filter((v) => v !== r.value))}
            />
            {r.label}
          </label>
        );
      })}
    </div>
  );
}
