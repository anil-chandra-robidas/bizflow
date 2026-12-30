import { Link } from 'react-router-dom';
import AlertBanner from '../../../components/common/AlertBanner.jsx';
import PageHeader from '../../../components/common/PageHeader.jsx';

export default function UserInvitePage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Invite User" subtitle="Invite delivery has been deliberately disabled until an approved provider is available." />
      <AlertBanner
        variant="warning"
        message="No email delivery provider is configured. Creating an invitation without a delivery path would leave users with unusable access records, so invitations are not being created or represented as sent."
      />
      <section className="max-w-3xl rounded-md border border-outline bg-surface-container p-5">
        <h2 className="font-title text-title-lg">Invitation workflow is blocked</h2>
        <p className="mt-2 text-body-md text-on-surface-variant">
          The secure invitation schema has been validated only as a proposal. No migration has been created or applied, and there is no verified email provider or acceptance workflow.
        </p>
        <Link to="/users" className="mt-5 inline-flex rounded bg-primary px-4 py-2.5 text-label-lg text-on-primary">Return to user management</Link>
      </section>
    </div>
  );
}
