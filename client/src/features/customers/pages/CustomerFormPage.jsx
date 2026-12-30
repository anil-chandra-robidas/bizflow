import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate, useParams } from 'react-router-dom';
import AlertBanner from '../../../components/common/AlertBanner.jsx';
import Button from '../../../components/common/Button.jsx';
import LoadingSpinner from '../../../components/common/LoadingSpinner.jsx';
import PageHeader from '../../../components/common/PageHeader.jsx';
import { useAuth } from '../../../hooks/useAuth.js';
import CustomerForm from '../components/CustomerForm.jsx';
import {
  clearSelectedCustomer,
  createCustomerThunk,
  fetchCustomerDetailThunk,
  selectCustomersState,
  updateCustomerThunk,
} from '../store/customersSlice.js';

export default function CustomerFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { company } = useAuth();
  const { selectedCustomer, loadingDetail, saving, error } = useSelector(selectCustomersState);
  const [form, setForm] = useState({
    name: '', contactPerson: '', email: '', phone: '', billingAddress: '',
    shippingAddress: '', taxNumber: '', paymentTerms: 'net_30',
    creditLimit: '0.00', status: 'active', notes: '',
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);

  useEffect(() => {
    if (isEdit && id) dispatch(fetchCustomerDetailThunk(id));
    else dispatch(clearSelectedCustomer());
    return () => dispatch(clearSelectedCustomer());
  }, [dispatch, isEdit, id]);

  useEffect(() => {
    if (isEdit && selectedCustomer && String(selectedCustomer.id) === String(id)) {
      setForm({
        name: selectedCustomer.name || '',
        contactPerson: selectedCustomer.contactPerson || '',
        email: selectedCustomer.email || '',
        phone: selectedCustomer.phone || '',
        billingAddress: selectedCustomer.billingAddress || '',
        shippingAddress: selectedCustomer.shippingAddress || '',
        taxNumber: selectedCustomer.taxNumber || '',
        paymentTerms: selectedCustomer.paymentTerms || 'net_30',
        creditLimit: String(selectedCustomer.creditLimit ?? '0.00'),
        status: selectedCustomer.status || 'active',
        notes: selectedCustomer.notes || '',
      });
    }
  }, [isEdit, id, selectedCustomer]);

  function updateField(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
    setFieldErrors((prev) => ({ ...prev, [field]: null }));
  }

  function validate() {
    const errors = {};
    const name = form.name.trim();
    if (!name) errors.name = 'Customer name is required.';
    else if (name.length > 200) errors.name = 'Customer name cannot exceed 200 characters.';
    if (form.contactPerson.trim().length > 150) errors.contactPerson = 'Contact person cannot exceed 150 characters.';
    if (form.email.trim()) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errors.email = 'Enter a valid email address.';
      else if (form.email.trim().length > 255) errors.email = 'Email cannot exceed 255 characters.';
    }
    if (form.phone.trim().length > 50) errors.phone = 'Phone cannot exceed 50 characters.';
    if (form.billingAddress.trim().length > 1000) errors.billingAddress = 'Billing address cannot exceed 1000 characters.';
    if (form.shippingAddress.trim().length > 1000) errors.shippingAddress = 'Shipping address cannot exceed 1000 characters.';
    if (form.taxNumber.trim().length > 100) errors.taxNumber = 'Tax number cannot exceed 100 characters.';
    if (!['net_30', 'net_15', 'due_on_receipt'].includes(form.paymentTerms)) errors.paymentTerms = 'Select valid payment terms.';
    const creditLimit = Number(form.creditLimit);
    if (form.creditLimit === '' || !Number.isFinite(creditLimit) || creditLimit < 0 || creditLimit > 999999999999.99) {
      errors.creditLimit = 'Enter a credit limit between 0 and 999999999999.99.';
    }
    if (!['active', 'inactive'].includes(form.status)) errors.status = 'Select a valid account status.';
    if (form.notes.trim().length > 2000) errors.notes = 'Notes cannot exceed 2000 characters.';
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitError(null);
    if (!validate()) return;

    const payload = {
      name: form.name.trim(),
      contactPerson: form.contactPerson.trim() || null,
      email: form.email.trim().toLowerCase() || null,
      phone: form.phone.trim() || null,
      billingAddress: form.billingAddress.trim() || null,
      shippingAddress: form.shippingAddress.trim() || null,
      taxNumber: form.taxNumber.trim() || null,
      paymentTerms: form.paymentTerms,
      creditLimit: Number(Number(form.creditLimit).toFixed(2)),
      status: form.status,
      notes: form.notes.trim() || null,
    };

    const action = isEdit
      ? await dispatch(updateCustomerThunk({ id, payload }))
      : await dispatch(createCustomerThunk(payload));

    if (isEdit ? updateCustomerThunk.fulfilled.match(action) : createCustomerThunk.fulfilled.match(action)) {
      navigate(`/customers/${isEdit ? id : action.payload.id}`, { replace: true });
    } else {
      setSubmitError(action.payload || `Failed to ${isEdit ? 'update' : 'create'} customer.`);
    }
  }

  if (isEdit && loadingDetail) return <LoadingSpinner label="Loading customer details..." />;

  if (isEdit && error && !selectedCustomer) {
    return (
      <div className="flex flex-col gap-4 max-w-5xl">
        <AlertBanner variant="error" message={error} />
        <Link to="/customers" className="font-label text-label-lg text-primary hover:underline">
          ← Back to Customer Directory
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 max-w-5xl">
      <PageHeader
        title={isEdit ? 'Edit Customer' : 'Add New Customer'}
        subtitle={isEdit ? 'Update customer account and billing information.' : 'Create a customer account for sales and payments.'}
        actions={
          <Link to={isEdit ? `/customers/${id}` : '/customers'}
            className="inline-flex items-center justify-center rounded bg-surface-container border border-outline text-on-surface px-4 py-2.5 font-label text-label-lg hover:bg-surface-container-low">
            Cancel
          </Link>
        }
      />
      {submitError && <AlertBanner variant="error" message={submitError} />}
      {error && <AlertBanner variant="error" message={error} />}
      <form onSubmit={handleSubmit} noValidate className="bg-surface-container border border-outline rounded-md p-6 shadow-sm">
        <CustomerForm
          form={form}
          updateField={updateField}
          fieldErrors={fieldErrors}
          isEdit={isEdit}
          currencyCode={company?.currencyCode || 'USD'}
        />
        <div className="mt-6 pt-5 border-t border-outline flex items-center justify-end gap-3">
          <Link to={isEdit ? `/customers/${id}` : '/customers'}
            className="rounded px-4 py-2.5 border border-outline text-on-surface font-label text-label-lg hover:bg-surface-container-low">
            Cancel
          </Link>
          <Button type="submit" loading={saving} icon={isEdit ? 'save' : 'person_add'}>
            {isEdit ? 'Save Customer' : 'Save Customer'}
          </Button>
        </div>
      </form>
    </div>
  );
}
