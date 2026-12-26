import { describe, expect, it, vi } from 'vitest';
import { useEffect } from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { Form } from 'antd';
import type { FormInstance } from 'antd/es/form/Form';
import { renderWithAntd } from '../../../test/render';

vi.mock('@refinedev/core', () => ({
  useList: () => ({ result: { data: [] } }),
}));
vi.mock('../../../shared/components/RichTextEditor', () => ({
  RichTextEditor: () => null,
}));
vi.mock('../../../shared/components/OSSUpload', () => ({
  OSSUpload: () => null,
}));
vi.mock('../../../shared/components/OSSUploadMultiple', () => ({
  OSSUploadMultiple: () => null,
}));

import { ArticleForm } from './ArticleForm';

function Harness({ isEdit, onReady }: { isEdit: boolean; onReady: (form: FormInstance) => void }) {
  const [form] = Form.useForm();
  useEffect(() => {
    onReady(form);
  }, [form, onReady]);
  return <ArticleForm form={form} isEdit={isEdit} />;
}

describe('ArticleForm 展示类型', () => {
  it('渲染展示类型三选一，默认选中普通（NORMAL）', async () => {
    const formRef = { current: null as FormInstance | null };
    renderWithAntd(<Harness isEdit={false} onReady={(f) => (formRef.current = f)} />);

    expect(screen.getByText('展示类型')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: '普通' })).toBeChecked();
    expect(screen.getByRole('radio', { name: '头图' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: '弹窗' })).toBeInTheDocument();
    await waitFor(() => expect(formRef.current?.getFieldValue('displayType')).toBe('NORMAL'));
  });

  it('切换为弹窗时表单值为 POPUP', async () => {
    const formRef = { current: null as FormInstance | null };
    renderWithAntd(<Harness isEdit={true} onReady={(f) => (formRef.current = f)} />);

    fireEvent.click(screen.getByRole('radio', { name: '弹窗' }));
    await waitFor(() => expect(formRef.current?.getFieldValue('displayType')).toBe('POPUP'));
  });
});
