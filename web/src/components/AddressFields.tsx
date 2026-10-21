import { BRAZILIAN_STATES, RESIDENCE_TYPES, STREET_TYPES } from '../adminUtils';

export type AddressFormValue = {
  residenceType: string;
  streetType: string;
  street: string;
  number: string;
  neighborhood: string;
  zipCode: string;
  city: string;
  state: string;
  country: string;
  notes: string;
};

export function emptyAddressForm(overrides: Partial<AddressFormValue> = {}): AddressFormValue {
  return {
    residenceType: 'Casa',
    streetType: 'Rua',
    street: '',
    number: '',
    neighborhood: '',
    zipCode: '',
    city: '',
    state: 'SP',
    country: 'Brasil',
    notes: '',
    ...overrides,
  };
}

type AddressFieldsProps = {
  value: AddressFormValue;
  onChange: (field: keyof AddressFormValue, value: string) => void;
  idPrefix: string;
};

export function AddressFields({ value, onChange, idPrefix }: AddressFieldsProps) {
  return (
    <>
      <label className="field">
        <span>Tipo de residência *</span>
        <select
          id={`${idPrefix}-residence`}
          value={value.residenceType}
          onChange={(event) => onChange('residenceType', event.target.value)}
        >
          {RESIDENCE_TYPES.map((type) => (
            <option key={type}>{type}</option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Tipo de logradouro *</span>
        <select
          id={`${idPrefix}-streettype`}
          value={value.streetType}
          onChange={(event) => onChange('streetType', event.target.value)}
        >
          {STREET_TYPES.map((type) => (
            <option key={type}>{type}</option>
          ))}
        </select>
      </label>
      <label className="field field--span-2">
        <span>Logradouro *</span>
        <input
          id={`${idPrefix}-street`}
          value={value.street}
          onChange={(event) => onChange('street', event.target.value)}
          required
        />
      </label>
      <label className="field">
        <span>Número *</span>
        <input
          id={`${idPrefix}-number`}
          value={value.number}
          onChange={(event) => onChange('number', event.target.value)}
          required
        />
      </label>
      <label className="field">
        <span>Bairro *</span>
        <input
          id={`${idPrefix}-neighborhood`}
          value={value.neighborhood}
          onChange={(event) => onChange('neighborhood', event.target.value)}
          required
        />
      </label>
      <label className="field">
        <span>CEP *</span>
        <input
          id={`${idPrefix}-zip`}
          value={value.zipCode}
          onChange={(event) => onChange('zipCode', event.target.value)}
          placeholder="00000-000"
          required
        />
      </label>
      <label className="field">
        <span>Cidade *</span>
        <input
          id={`${idPrefix}-city`}
          value={value.city}
          onChange={(event) => onChange('city', event.target.value)}
          required
        />
      </label>
      <label className="field">
        <span>Estado *</span>
        <select
          id={`${idPrefix}-state`}
          value={value.state}
          onChange={(event) => onChange('state', event.target.value)}
        >
          {BRAZILIAN_STATES.map((uf) => (
            <option key={uf}>{uf}</option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>País *</span>
        <input
          id={`${idPrefix}-country`}
          value={value.country}
          onChange={(event) => onChange('country', event.target.value)}
          required
        />
      </label>
      <label className="field field--span-2">
        <span>Observações</span>
        <input
          id={`${idPrefix}-notes`}
          value={value.notes}
          onChange={(event) => onChange('notes', event.target.value)}
          placeholder="Opcional"
        />
      </label>
    </>
  );
}
