// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, cleanup } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  get: vi.fn(), post: vi.fn(), put: vi.fn(),
  t: (_key: string, fallback: string) => fallback,
}));
vi.mock('../../api/client', () => ({ api: mocks }));
vi.mock('../../i18n', () => ({ useLanguage: () => ({ language: 'en', dir: 'ltr', t: mocks.t }) }));
vi.mock('../../store/theme', () => ({ useThemeStore: () => ({ theme: 'light' }) }));
vi.mock('../components/AuthContext', () => ({ useAuth: () => ({ user: { id: 1, role: 1 } }) }));
vi.mock('../../components/Toast', () => ({ default: ({message}: any) => <output>{message}</output> }));
vi.mock('../components/TreesBuilder', () => ({
  default: ({ setPeople, onAutoSave }: any) => <>{['first', 'latest'].map(name =>
    <button key={name} onClick={() => { const people = [{ id: 'I1', name }]; setPeople(people); onAutoSave(people); }}>{name}</button>)}</>,
  parseGedcom: () => [{ id: 'I1', name: 'original' }],
  parseGedcomX: () => [],
  buildGedcom: (people: any[]) => JSON.stringify(people),
  buildGedcom7: (people: any[]) => JSON.stringify(people),
  buildGedcomXJson: (people: any[]) => JSON.stringify(people),
  buildGedcomXXml: (people: any[]) => JSON.stringify(people),
}));
import Trees from './Trees';

afterEach(() => { cleanup(); vi.useRealTimers(); vi.clearAllMocks(); });

it('persists edits made while the preceding autosave is still in flight', async () => {
  mocks.get.mockImplementation(async (url: string) => ({ data: url.includes('/gedcom')
    ? '0 HEAD\n0 @I1@ INDI\n1 NAME Original\n0 TRLR'
    : [{ id: 7001, title: 'Save race family', user_id: 1, gedcom_path: '/tree.ged' }] }));
  let finishFirst!: (value: any) => void;
  mocks.put.mockImplementationOnce(() => new Promise(resolve => { finishFirst = resolve; }))
    .mockResolvedValue({ data: { id: 7001 } });
  render(<Trees />);
  fireEvent.click(screen.getByTitle('See My Trees'));
  fireEvent.click(await screen.findByText('Save race family'));
  await waitFor(() => expect(mocks.get.mock.calls.some(([url]) => url.includes('/gedcom'))).toBe(true));
  vi.useFakeTimers();
  fireEvent.click(screen.getByText('first'));
  await act(async () => { await vi.advanceTimersByTimeAsync(650); });
  expect(mocks.put).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByText('latest'));
  await act(async () => { await vi.advanceTimersByTimeAsync(650); });
  await act(async () => { finishFirst({ data: { id: 7001 } }); });
  await act(async () => { await vi.advanceTimersByTimeAsync(650); });
  expect(mocks.put).toHaveBeenCalledTimes(2);
  const file = mocks.put.mock.calls[1][1].get('file');
  vi.useRealTimers();
  const contents = await new Promise(resolve => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.readAsText(file);
  });
  expect(contents).toContain('latest');
});

it.each([true, false])('creates and reopens a tree without auto-suggesting title on file upload, initial upload = %s', async (upload) => {
  const rows: any[] = [];
  mocks.get.mockImplementation(async (url: string) => ({data: url.includes('/gedcom')
    ? '0 HEAD\n0 @I1@ INDI\n1 NAME Ada /Test/\n0 TRLR' : rows}));
  mocks.post.mockImplementation(async (_url, body) => {
    rows.push({id: upload ? 88 : 89, user_id: 1, title: body.get('title'),
      gedcom_path: body.has('file') ? '/tree.ged' : null});
    return {data: rows[0]};
  });
  mocks.put.mockResolvedValue({data: {id: 89}});
  const attach = async () => {
    const file = new File(['0 HEAD'], 'sample.ged');
    Object.assign(file, {text: async () => '0 HEAD\n1 TITL Family Register\n0 @I1@ INDI\n1 NAME Ada /Test/\n0 TRLR'});
    fireEvent.change(document.querySelector('input[type=file]')!, {target: {files: [file]}});
    await waitFor(() => expect(screen.getAllByText(/sample.ged/).length).toBeGreaterThan(0));
  };
  const view = render(<Trees />);
  fireEvent.click(screen.getByTitle('Add Tree'));
  const title = screen.getByPlaceholderText('e.g. Famille Ben Mohamed') as HTMLInputElement;
  const expected = upload ? 'User Entered Lineage' : 'Manual Metadata Tree';
  if (upload) {
    await attach();
    // Uploading a file must NEVER suggest or pre-fill the title field
    expect(title.value).toBe('');
    // Verify user can remove the uploaded file and re-upload cleanly
    fireEvent.click(screen.getByTitle('Retirer'));
    expect(screen.queryByTitle('Retirer')).toBeNull();
    expect(screen.getByText('Fichier GEDCOM retiré.')).toBeTruthy();
    await attach();
    expect(title.value).toBe('');
    // Saving without entering a title prompts the user via toast
    fireEvent.click(screen.getByText('Save Tree'));
    await screen.findByText('Title is required');
    expect(mocks.post).not.toHaveBeenCalled();
  }
  fireEvent.change(title, {target: {value: expected}});
  expect(title.value).toBe(expected);
  fireEvent.click(screen.getByText('Save Tree'));
  await screen.findByText('Tree saved.');
  expect(mocks.post.mock.calls[0][1].has('file')).toBe(upload);
  expect(mocks.post.mock.calls[0][1].get('title')).toBe(expected);
  view.unmount();
  render(<Trees />);
  fireEvent.click(screen.getByTitle('See My Trees'));
  fireEvent.click(await screen.findByText(expected));
  if (!upload) {
    expect(mocks.get.mock.calls.some(([url]) => url.includes('/gedcom'))).toBe(false);
    fireEvent.click(screen.getByTitle('Edit Tree'));
    await attach();
    const editTitle = screen.getByPlaceholderText('e.g. Famille Ben Mohamed') as HTMLInputElement;
    expect(editTitle.value).toBe(expected);
    fireEvent.click(screen.getByText('Update Tree'));
    await screen.findByText('Tree updated.');
    expect(mocks.put.mock.calls[0][1].get('file').name).toBe('sample.ged');
    expect(mocks.put.mock.calls[0][1].get('title')).toBe(expected);
    rows[0].gedcom_path = '/attached.ged';
    await waitFor(() => expect((screen.getByText('Refresh').closest('button') as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByText('Refresh'));
    await waitFor(() => expect(mocks.get.mock.calls.some(([url]) => url.includes('/89/gedcom'))).toBe(true));
  }
});
