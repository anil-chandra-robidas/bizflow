import { useNavigate } from 'react-router-dom';
import Button from '../components/common/Button.jsx';
import EmptyState from '../components/common/EmptyState.jsx';
import PageHeader from '../components/common/PageHeader.jsx';
import StatusBadge from '../components/common/StatusBadge.jsx';

export default function ModulePlaceholderPage({
  title,
  subtitle = 'This ERP module is scheduled for an upcoming implementation phase.',
  icon = 'construction',
}) {
  const navigate = useNavigate();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={title}
        subtitle={subtitle}
        badge={<StatusBadge status="info" label="Upcoming Phase" />}
        actions={
          <Button variant="secondary" icon="arrow_back" onClick={() => navigate('/dashboard')}>
            Back to Dashboard
          </Button>
        }
      />

      <div className="bg-surface-container border border-outline rounded-md p-8 shadow-sm">
        <EmptyState
          icon={icon}
          title={`${title} Module Pending`}
          description="Phase 4 covers the Application Shell and Executive Dashboard. Full CRUD and transactional workflows for this module will be implemented in the next phase."
          action={
            <Button variant="primary" icon="dashboard" onClick={() => navigate('/dashboard')}>
              Return to Dashboard
            </Button>
          }
        />
      </div>
    </div>
  );
}
