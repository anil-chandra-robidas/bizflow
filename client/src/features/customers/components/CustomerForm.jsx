import FormField from '../../../components/forms/FormField.jsx';

export default function CustomerForm({
  form,
  updateField,
  fieldErrors,
  isEdit = false,
  currencyCode = 'USD',
}) {
  const inputClass =
    'w-full rounded bg-surface border border-outline text-on-surface px-3.5 py-2.5 font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary';

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div className="md:col-span-2">
        <FormField label="Customer / Company Name" htmlFor="customer-name" error={fieldErrors.name}>
          <input id="customer-name" type="text" required value={form.name}
            onChange={(e) => updateField('name', e.target.value)} placeholder="Acme Corporation" className={inputClass} />
        </FormField>
      </div>
      <FormField label="Email Address" htmlFor="customer-email" error={fieldErrors.email}>
        <input id="customer-email" type="email" value={form.email}
          onChange={(e) => updateField('email', e.target.value)} placeholder="accounts@example.com" className={inputClass} />
      </FormField>
      <FormField label="Phone Number" htmlFor="customer-phone" error={fieldErrors.phone}>
        <input id="customer-phone" type="tel" value={form.phone}
          onChange={(e) => updateField('phone', e.target.value)} placeholder="+1 555 0100" className={inputClass} />
      </FormField>
      <FormField label="Contact Person" htmlFor="customer-contact" error={fieldErrors.contactPerson}>
        <input id="customer-contact" type="text" value={form.contactPerson}
          onChange={(e) => updateField('contactPerson', e.target.value)} placeholder="Jane Smith" className={inputClass} />
      </FormField>
      <FormField label="Tax Number" htmlFor="customer-tax" error={fieldErrors.taxNumber}>
        <input id="customer-tax" type="text" value={form.taxNumber}
          onChange={(e) => updateField('taxNumber', e.target.value)} placeholder="Tax / VAT number" className={inputClass} />
      </FormField>
      <div className="md:col-span-2">
        <FormField label="Billing Address" htmlFor="customer-billing" error={fieldErrors.billingAddress}>
          <textarea id="customer-billing" rows={3} value={form.billingAddress}
            onChange={(e) => updateField('billingAddress', e.target.value)} placeholder="Street, city, region, postal code" className={inputClass} />
        </FormField>
      </div>
      <div className="md:col-span-2">
        <FormField label="Shipping Address" htmlFor="customer-shipping" error={fieldErrors.shippingAddress}>
          <textarea id="customer-shipping" rows={3} value={form.shippingAddress}
            onChange={(e) => updateField('shippingAddress', e.target.value)} placeholder="Delivery address" className={inputClass} />
        </FormField>
      </div>
      <FormField label="Payment Terms" htmlFor="customer-payment-terms" error={fieldErrors.paymentTerms}>
        <select id="customer-payment-terms" value={form.paymentTerms}
          onChange={(e) => updateField('paymentTerms', e.target.value)} className={inputClass}>
          <option value="net_30">Net 30</option>
          <option value="net_15">Net 15</option>
          <option value="due_on_receipt">Due on Receipt</option>
        </select>
      </FormField>
      <FormField label={`Credit Limit (${currencyCode})`} htmlFor="customer-credit" error={fieldErrors.creditLimit}>
        <input id="customer-credit" type="number" step="0.01" min="0" max="999999999999.99" value={form.creditLimit}
          onChange={(e) => updateField('creditLimit', e.target.value)} placeholder="0.00" className={`${inputClass} tabular-nums`} />
      </FormField>
      <FormField label="Account Status" htmlFor="customer-status" error={fieldErrors.status}>
        <select id="customer-status" value={form.status}
          onChange={(e) => updateField('status', e.target.value)} className={inputClass}>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </FormField>
      {isEdit && (
        <div className="flex items-end pb-2">
          <span className="font-label text-label-sm text-on-surface-variant">
            “On Hold” accounts are represented as Inactive.
          </span>
        </div>
      )}
      <div className="md:col-span-2">
        <FormField label="Notes" htmlFor="customer-notes" error={fieldErrors.notes}>
          <textarea id="customer-notes" rows={4} value={form.notes}
            onChange={(e) => updateField('notes', e.target.value)} placeholder="Internal customer notes" className={inputClass} />
        </FormField>
      </div>
    </div>
  );
}
