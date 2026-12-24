import { notFound } from 'next/navigation';
import EmailAction from './email-action';

export default async function MailPage({
  params,
}: PageProps<'/email/[action]'>) {
  const { action } = await params;
  if (action !== 'confirm' && action !== 'stop') notFound();
  return <EmailAction action={action} />;
}
