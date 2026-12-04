import { useState } from "react";

const SPACE_OPTIONS = [
  { value: "amphi", label: "Amphithéâtre" },
  { value: "td_tp", label: "TD / TP" },
  { value: "labo", label: "Laboratoire pédagogique" },
  { value: "reunion", label: "Salle de réunion" },
  { value: "visio", label: "Visioconférence" },
  { value: "sport", label: "Espace sportif" },
];

export function RoomModal({
  initialData,
  onClose,
  onSubmit,
  title,
  pending,
}: {
  initialData?: any;
  onClose: () => void;
  onSubmit: (data: any) => void;
  title: string;
  pending?: boolean;
}) {
  const [code, setCode] = useState(initialData?.code || "");
  const [name, setName] = useState(initialData?.name || "");
  const [spaceType, setSpaceType] = useState(initialData?.space_type || "td_tp");
  const [buildingCode, setBuildingCode] = useState(initialData?.building_code || "A");
  const [floor, setFloor] = useState<number>(initialData?.floor ?? 0);
  const [capacityNom, setCapacityNom] = useState<number>(initialData?.capacity_nom || 40);
  const [capacityMax, setCapacityMax] = useState<number>(initialData?.capacity_max || 46);
  const [department, setDepartment] = useState(initialData?.department || "Département Informatique");
  const [manager, setManager] = useState(initialData?.manager || "Mme L. Benali");
  const [status, setStatus] = useState(initialData?.status || "disponible");
  const [surfaceM2, setSurfaceM2] = useState<number>(initialData?.surface_m2 || 55);

  const [vp, setVp] = useState<boolean>(initialData?.equipment?.vp ?? true);
  const [tbi, setTbi] = useState<boolean>(initialData?.equipment?.tbi ?? false);
  const [clim, setClim] = useState<boolean>(initialData?.equipment?.clim ?? true);
  const [pmr, setPmr] = useState<boolean>(initialData?.equipment?.pmr ?? false);
  const [reseau, setReseau] = useState<boolean>(initialData?.equipment?.reseau ?? true);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      code: code.trim().toUpperCase(),
      name: name.trim(),
      space_type: spaceType,
      building_code: buildingCode,
      floor: Number(floor),
      capacity_nom: Number(capacityNom),
      capacity_max: Number(capacityMax),
      department,
      manager,
      status,
      surface_m2: Number(surfaceM2),
      built_year: initialData?.built_year || 2012,
      equipment: { vp, tbi, clim, pmr, reseau },
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-xl border border-line-subtle bg-surface p-6 shadow-xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-line-subtle pb-3">
          <h2 className="text-base font-bold text-ink">{title}</h2>
          <button type="button" onClick={onClose} className="text-xs text-ink-3 hover:text-ink">
            Fermer
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium text-ink-2">Code unique (SA-02)</label>
              <input
                disabled={!!initialData}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Ex: TD-A109"
                required
                className="w-full rounded-lg border border-line bg-surface px-3 py-1.5 font-mono text-ink disabled:bg-subtle"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-ink-2">Type d espace (SA-01)</label>
              <select
                value={spaceType}
                onChange={(e) => setSpaceType(e.target.value)}
                className="w-full rounded-lg border border-line bg-surface px-3 py-1.5 text-ink"
              >
                {SPACE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block font-medium text-ink-2">Nom complet</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Salle TD A109"
              required
              className="w-full rounded-lg border border-line bg-surface px-3 py-1.5 text-ink"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block font-medium text-ink-2">Bâtiment</label>
              <select
                value={buildingCode}
                onChange={(e) => setBuildingCode(e.target.value)}
                className="w-full rounded-lg border border-line bg-surface px-3 py-1.5 text-ink"
              >
                <option value="A">Bâtiment A</option>
                <option value="B">Bâtiment B</option>
                <option value="C">Complexe C</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block font-medium text-ink-2">Étage (Niveau)</label>
              <input
                type="number"
                min={0}
                max={6}
                value={floor}
                onChange={(e) => setFloor(Number(e.target.value))}
                className="w-full rounded-lg border border-line bg-surface px-3 py-1.5 text-ink"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-ink-2">Surface (m²)</label>
              <input
                type="number"
                min={10}
                value={surfaceM2}
                onChange={(e) => setSurfaceM2(Number(e.target.value))}
                className="w-full rounded-lg border border-line bg-surface px-3 py-1.5 text-ink"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium text-ink-2">Capacité nominale</label>
              <input
                type="number"
                min={1}
                value={capacityNom}
                onChange={(e) => setCapacityNom(Number(e.target.value))}
                className="w-full rounded-lg border border-line bg-surface px-3 py-1.5 text-ink"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-ink-2">Capacité maximale</label>
              <input
                type="number"
                min={1}
                value={capacityMax}
                onChange={(e) => setCapacityMax(Number(e.target.value))}
                className="w-full rounded-lg border border-line bg-surface px-3 py-1.5 text-ink"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block font-medium text-ink-2">Entité de rattachement</label>
              <input
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full rounded-lg border border-line bg-surface px-3 py-1.5 text-ink"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-ink-2">Responsable</label>
              <input
                value={manager}
                onChange={(e) => setManager(e.target.value)}
                className="w-full rounded-lg border border-line bg-surface px-3 py-1.5 text-ink"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-ink-2">Statut</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full rounded-lg border border-line bg-surface px-3 py-1.5 text-ink"
              >
                <option value="disponible">Disponible</option>
                <option value="maintenance">Maintenance</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block font-medium text-ink-2">Équipements (SA-02)</label>
            <div className="grid grid-cols-3 gap-2 rounded-lg border border-line-subtle bg-canvas p-3">
              <label className="flex items-center gap-1.5 text-ink">
                <input type="checkbox" checked={vp} onChange={(e) => setVp(e.target.checked)} /> VP
              </label>
              <label className="flex items-center gap-1.5 text-ink">
                <input type="checkbox" checked={tbi} onChange={(e) => setTbi(e.target.checked)} /> TBI
              </label>
              <label className="flex items-center gap-1.5 text-ink">
                <input type="checkbox" checked={clim} onChange={(e) => setClim(e.target.checked)} /> Clim
              </label>
              <label className="flex items-center gap-1.5 text-ink">
                <input type="checkbox" checked={pmr} onChange={(e) => setPmr(e.target.checked)} /> Accès PMR
              </label>
              <label className="flex items-center gap-1.5 text-ink">
                <input type="checkbox" checked={reseau} onChange={(e) => setReseau(e.target.checked)} /> Réseau
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-line-subtle pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-line px-4 py-2 font-medium text-ink-2 hover:bg-subtle"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={pending}
              className="rounded-lg bg-primary px-4 py-2 font-semibold text-white hover:bg-primary-hover disabled:opacity-50"
            >
              {pending ? "Enregistrement..." : "Enregistrer"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}