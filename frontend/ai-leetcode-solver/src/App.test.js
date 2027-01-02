import { fireEvent, render, screen } from '@testing-library/react';
import axios from 'axios';
import App from './App';

jest.mock('axios', () => ({ post: jest.fn() }));

const originalCreateObjectURL = URL.createObjectURL;

beforeEach(() => {
  URL.createObjectURL = file => 'blob:' + file.name;
});

afterEach(() => {
  jest.restoreAllMocks();
  if (originalCreateObjectURL) URL.createObjectURL = originalCreateObjectURL;
  else delete URL.createObjectURL;
});

function upload(name, trigger) {
  const file = new File(['synthetic'], name, { type: 'image/png' });
  // Simulate the file picker opened by the visible button or image.
  jest.spyOn(HTMLInputElement.prototype, 'click').mockImplementationOnce(function () {
    fireEvent.change(this, { target: { files: [file] } });
  });
  fireEvent.click(trigger);
  expect(screen.getByRole('img', { name: 'Uploaded Leetcode Problem' }))
    .toHaveAttribute('src', 'blob:' + name);
  return file;
}

function solve(file) {
  const button = screen.getByRole('button', { name: 'Solve' });
  fireEvent.click(button);
  expect(button).toBeDisabled();
  expect(screen.getByRole('progressbar')).toBeInTheDocument();
  const [url, body] = axios.post.mock.calls[0];
  expect(url).toBe('http://localhost:81/solver');
  expect(body.get('image')).toBe(file);
}

test('solves an uploaded image and restores it from history', async () => {
  axios.post.mockResolvedValueOnce({ data: { text: 'Example solution' } });
  render(<App />);
  expect(screen.getByRole('heading', { name: 'AI Leetcode Solver' })).toBeInTheDocument();
  const file = upload('first.png', screen.getByRole('button', { name: /upload image/i }));
  solve(file);
  const history = await screen.findByRole('img', { name: 'History 0' });
  expect(screen.getAllByText('Example solution')).toHaveLength(2);
  expect(screen.getByRole('button', { name: 'Solve' })).toBeEnabled();

  upload('second.png', screen.getByRole('img', { name: 'Uploaded Leetcode Problem' }));
  expect(screen.getAllByText('Example solution')).toHaveLength(1);
  fireEvent.click(history);
  expect(screen.getByRole('img', { name: 'Uploaded Leetcode Problem' }))
    .toHaveAttribute('src', 'blob:first.png');
  expect(screen.getAllByText('Example solution')).toHaveLength(2);
  expect(axios.post).toHaveBeenCalledTimes(1);
});

test('a rejected solve leaves no history and allows another attempt', async () => {
  const error = new Error('offline');
  axios.post.mockRejectedValueOnce(error);
  const report = jest.spyOn(console, 'error').mockImplementationOnce(() => {});
  render(<App />);
  solve(upload('failed.png', screen.getByRole('button', { name: /upload image/i })));
  expect(await screen.findByRole('button', { name: 'Solve' })).toBeEnabled();
  expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  expect(screen.queryByRole('img', { name: /history/i })).not.toBeInTheDocument();
  expect(report).toHaveBeenCalledWith('Error solving the problem:', error);
});
