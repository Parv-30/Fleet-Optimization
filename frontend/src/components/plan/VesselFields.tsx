import { FLEET_CATALOG, VESSEL_TYPES, VESSEL_TYPE_LABELS, type VesselType } from '../../types';
import SegmentedControl from '../ui/SegmentedControl';
import { Field, Group } from './Field';
import { errorClass, hintClass, inputClass, selectClass } from './fieldClasses';
import { capacityProblem, type PlanFields, type VesselMode } from './planModel';

interface Props {
  fields: PlanFields;
  update: (patch: Partial<PlanFields>) => void;
}

export default function VesselFields({ fields, update }: Props) {
  const cargo = Number(fields.cargoTonnes) || 0;
  const problem = capacityProblem(fields);
  return (
    <>
      <Group title="Cargo" hideTitle>
        <Field label="Cargo, tonnes">
          {(id) => (
            <input
              id={id}
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              value={fields.cargoTonnes}
              onChange={(e) => update({ cargoTonnes: e.target.value })}
              aria-invalid={problem !== ''}
              className={`font-data ${inputClass}`}
            />
          )}
        </Field>
        {!fields.cargoTonnes && (
          <p role="status" className={hintClass}>
            Without a cargo figure, cargo satisfaction and fleet utilization will be identical for every option.
          </p>
        )}
      </Group>

      <Group title="Vessel">
        <SegmentedControl<VesselMode>
          label="Vessel choice"
          value={fields.vesselMode}
          onChange={(vesselMode) => update({ vesselMode })}
          options={[
            { value: 'open', label: 'Any vessel' },
            { value: 'type', label: 'By type' },
            { value: 'exact', label: 'One vessel' },
          ]}
        />

        {fields.vesselMode === 'type' && (
          <Field label="Vessel type">
            {(id) => (
              <select
                id={id}
                value={fields.vesselType}
                onChange={(e) => update({ vesselType: e.target.value as VesselType })}
                className={selectClass}
              >
                {VESSEL_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {VESSEL_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            )}
          </Field>
        )}

        {fields.vesselMode === 'exact' && (
          <>
            <Field label="Vessel">
              {(id) => (
                <select
                  id={id}
                  value={fields.vesselId}
                  onChange={(e) => update({ vesselId: e.target.value })}
                  className={selectClass}
                >
                  <option value="">Select a vessel…</option>
                  {FLEET_CATALOG.map((v) => (
                    <option key={v.vessel_id} value={v.vessel_id}>
                      {v.vessel_id} · {VESSEL_TYPE_LABELS[v.vessel_type]} · {v.capacity_tonnes.toLocaleString('en-US')} t
                      {v.capacity_tonnes < cargo ? ' (too small)' : ''}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            {!fields.vesselId && <p className={hintClass}>Until you select one, any vessel is searched.</p>}
          </>
        )}

        {problem && (
          <p role="alert" className={errorClass}>
            {problem}
          </p>
        )}
    </Group>
    </>
  );
}
