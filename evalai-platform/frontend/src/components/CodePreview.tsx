import { FileCode2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { FilePreview } from '../api/types';
import { Modal, cx } from './ui';

export default function CodePreview({ open, onClose, files, title }: { open: boolean; onClose: () => void; files: FilePreview[]; title: string }) {
  const [active, setActive] = useState(0);
  useEffect(() => setActive(0), [files]);
  const file = files[active];
  const lines = file ? file.content.split('\n') : [];

  return (
    <Modal open={open} onClose={onClose} title={title} width="max-w-6xl">
      {files.length === 0 ? (
        <div className="px-6 py-16 text-center text-sm text-slate-500">No readable files yet. The submission may still be processing.</div>
      ) : (
        <div className="flex h-[75vh] min-h-0">
          {files.length > 1 && (
            <div className="w-60 shrink-0 overflow-y-auto border-r border-slate-200 bg-slate-50 py-2">
              {files.map((f, i) => (
                <button
                  key={f.path + i}
                  onClick={() => setActive(i)}
                  className={cx(
                    'flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs',
                    i === active ? 'bg-white font-semibold text-navy shadow-sm' : 'text-slate-600 hover:bg-white',
                  )}
                  title={f.path}
                >
                  <FileCode2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span className="truncate">{f.path}</span>
                </button>
              ))}
            </div>
          )}
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-2 text-xs">
              <span className="font-mono text-slate-700">{file?.path}</span>
              <span className="text-slate-400">
                {file?.language} · {lines.length} lines
              </span>
            </div>
            <div className="code-scroll flex-1 overflow-auto bg-[#0F1B2D]">
              <pre className="min-w-max py-3 font-mono text-[12.5px] leading-[1.6] text-slate-200">
                {lines.map((ln, i) => (
                  <div key={i} className={cx('flex', ln.startsWith('# %%') && 'mt-2 bg-white/5 text-gold')}>
                    <span className="sticky left-0 w-12 shrink-0 select-none bg-[#0F1B2D] pr-4 text-right text-slate-500">{i + 1}</span>
                    <span className="pr-6">{ln || ' '}</span>
                  </div>
                ))}
              </pre>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
