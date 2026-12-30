import { useEffect, useState } from 'react';
import AlertBanner from '../../../components/common/AlertBanner.jsx';
import Button from '../../../components/common/Button.jsx';
import Modal from '../../../components/common/Modal.jsx';
import FormField from '../../../components/forms/FormField.jsx';

function suggestCode(name) {
  const words = String(name || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, '')
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return '';
  const suffix = words[0].slice(0, 4);
  return `CAT-${suffix}`;
}

export default function CategoryFormModal({
  isOpen,
  onClose,
  category = null,
  saving = false,
  onSubmit,
}) {
  const isEdit = Boolean(category);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [codeTouched, setCodeTouched] = useState(false);
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState('active');
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    setFieldErrors({});
    setSubmitError(null);
    if (category) {
      setName(category.name || '');
      setCode(category.code || '');
      setCodeTouched(true);
      setDescription(category.description || '');
      setStatus(category.status || 'active');
    } else {
      setName('');
      setCode('');
      setCodeTouched(false);
      setDescription('');
      setStatus('active');
    }
  }, [isOpen, category]);

  function handleNameChange(val) {
    setName(val);
    if (!isEdit && !codeTouched) {
      setCode(suggestCode(val));
    }
  }

  function validate() {
    const errors = {};
    const trimmedName = name.trim();
    const trimmedCode = code.trim().toUpperCase();

    if (!trimmedName) {
      errors.name = 'Category name is required.';
    } else if (trimmedName.length > 120) {
      errors.name = 'Category name cannot exceed 120 characters.';
    }

    if (!trimmedCode) {
      errors.code = 'Category code is required.';
    } else if (!/^[A-Za-z0-9_-]+$/.test(trimmedCode)) {
      errors.code = 'Code may only contain letters, numbers, hyphens, and underscores.';
    } else if (trimmedCode.length > 50) {
      errors.code = 'Code cannot exceed 50 characters.';
    }

    if (description.trim().length > 1000) {
      errors.description = 'Description cannot exceed 1000 characters.';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleFormSubmit(e) {
    e.preventDefault();
    setSubmitError(null);
    if (!validate()) return;

    const result = await onSubmit({
      name: name.trim(),
      code: code.trim().toUpperCase(),
      description: description.trim() || null,
      status,
    });

    if (result?.error) {
      setSubmitError(result.error);
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={saving ? undefined : onClose}
      title={isEdit ? 'Edit Category' : 'Add Category'}
      subtitle={
        isEdit
          ? `Update catalog classification for ${category.code}`
          : 'Create a product category for catalog organization and reporting.'
      }
      size="md"
    >
      <form onSubmit={handleFormSubmit} className="flex flex-col gap-4" noValidate>
        {submitError && <AlertBanner variant="error" message={submitError} />}

        <FormField label="Category Name" htmlFor="cat-name" error={fieldErrors.name}>
          <input
            id="cat-name"
            type="text"
            value={name}
            onChange={(e) => handleNameChange(e.target.value)}
            placeholder="e.g., Safety Gear"
            className="w-full rounded bg-surface border border-outline text-on-surface px-3.5 py-2 font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
          />
        </FormField>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="Code" htmlFor="cat-code" error={fieldErrors.code}>
            <input
              id="cat-code"
              type="text"
              value={code}
              onChange={(e) => {
                setCodeTouched(true);
                setCode(e.target.value.toUpperCase());
              }}
              placeholder="e.g., CAT-SAFE"
              className="w-full rounded bg-surface border border-outline text-on-surface font-mono text-mono-sm px-3.5 py-2 uppercase focus:border-primary focus:ring-1 focus:ring-primary"
            />
          </FormField>

          <FormField label="Status" htmlFor="cat-status">
            <select
              id="cat-status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-full rounded bg-surface border border-outline text-on-surface px-3.5 py-2 font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </FormField>
        </div>

        <FormField label="Description" htmlFor="cat-description" error={fieldErrors.description}>
          <textarea
            id="cat-description"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional notes about products in this category..."
            className="w-full rounded bg-surface border border-outline text-on-surface px-3.5 py-2 font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
          />
        </FormField>

        <div className="flex justify-end gap-3 pt-2 border-t border-outline">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            {isEdit ? 'Save Changes' : 'Save Category'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
