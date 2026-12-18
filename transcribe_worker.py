"""Local video/audio -> text worker (faster-whisper).

server.py isse alag venv (.venv-transcribe) ke python se chalata hai.
Progress state.json me likhta hai; server use poll karke UI ko deta hai.
"""
import argparse
import json
import os
import sys
import time
import traceback

os.environ.setdefault('HF_HUB_DISABLE_SYMLINKS_WARNING', '1')


def _setup_cuda_dlls():
    """Windows: pip se aaye nvidia cuBLAS / cuDNN DLLs ko visible banata hai."""
    if os.name != 'nt':
        return
    site = os.path.join(sys.prefix, 'Lib', 'site-packages')
    for pkg in ('cublas', 'cudnn', 'cuda_runtime', 'cuda_nvrtc'):
        d = os.path.join(site, 'nvidia', pkg, 'bin')
        if os.path.isdir(d):
            try:
                os.add_dll_directory(d)
            except Exception:
                pass
            os.environ['PATH'] = d + os.pathsep + os.environ.get('PATH', '')


_setup_cuda_dlls()


def write_state(path, state):
    """Atomic state write with Windows-safe retries.

    Server har 0.7s me state.json padhta hai; Windows par jab reader ne file
    kholi hoti hai to os.replace() WinError 5 (Access denied) de sakta hai.
    Isliye unique temp file + retry, aur last resort me direct overwrite.
    """
    data = json.dumps(state, ensure_ascii=False)
    tmp = '%s.%d.tmp' % (path, os.getpid())
    with open(tmp, 'w', encoding='utf-8') as f:
        f.write(data)
    last_err = None
    for i in range(40):
        try:
            os.replace(tmp, path)
            return
        except PermissionError as e:
            last_err = e
            time.sleep(0.015 * min(i + 1, 10))
        except OSError as e:
            last_err = e
            time.sleep(0.015 * min(i + 1, 10))
    try:
        with open(path, 'w', encoding='utf-8') as f:
            f.write(data)
    except Exception:
        raise last_err or RuntimeError('state write failed')
    finally:
        try:
            os.remove(tmp)
        except OSError:
            pass


def load_model(model_name, model_dir, device_pref):
    from faster_whisper import WhisperModel
    errors = []
    tries = []
    if device_pref in ('auto', 'cuda'):
        tries.append(('cuda', 'float16'))
        tries.append(('cuda', 'int8_float16'))
    if device_pref in ('auto', 'cpu'):
        tries.append(('cpu', 'int8'))
    for dev, ct in tries:
        try:
            m = WhisperModel(
                model_name,
                device=dev,
                compute_type=ct,
                download_root=model_dir,
                cpu_threads=max(4, (os.cpu_count() or 4) - 2),
                num_workers=1,
            )
            return m, dev, ct
        except Exception as e:  # CUDA libs missing etc. -> next option
            errors.append('%s/%s: %s' % (dev, ct, e))
    raise RuntimeError('Model load fail: ' + ' | '.join(errors))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--input', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--txt', required=True)
    ap.add_argument('--model', default='medium')
    ap.add_argument('--language', default='auto')
    ap.add_argument('--model-dir', default='')
    ap.add_argument('--device', default='auto')
    args = ap.parse_args()

    model_dir = args.model_dir or None
    if model_dir:
        os.makedirs(model_dir, exist_ok=True)

    state = {
        'status': 'loading',
        'progress': 0.0,
        'segments': [],
        'language': None,
        'language_probability': None,
        'model': args.model,
        'message': 'Model load ho raha hai (pehli baar model download ho sakta hai)...',
        'started': time.time(),
    }
    write_state(args.out, state)

    try:
        model, dev, ct = load_model(args.model, model_dir, args.device)
        state.update({
            'message': 'Model ready (%s). Video/audio padha ja raha hai...' % dev.upper(),
            'device': dev,
            'compute_type': ct,
        })
        write_state(args.out, state)

        lang = None if args.language in ('', 'auto') else args.language
        segments, info = model.transcribe(
            args.input,
            language=lang,
            task='transcribe',
            beam_size=5,
            vad_filter=True,
            vad_parameters=dict(min_silence_duration_ms=500),
            condition_on_previous_text=True,
            temperature=[0.0, 0.2, 0.4, 0.6, 0.8, 1.0],
        )
        duration = float(getattr(info, 'duration', 0) or 0)
        state.update({
            'status': 'transcribing',
            'language': getattr(info, 'language', None),
            'language_probability': float(getattr(info, 'language_probability', 0) or 0),
            'duration': duration,
            'message': 'Transcribe ho raha hai...',
        })
        write_state(args.out, state)

        lines = []
        last_write = 0.0
        for seg in segments:
            text = (seg.text or '').strip()
            if text:
                state['segments'].append({
                    'start': round(float(seg.start), 2),
                    'end': round(float(seg.end), 2),
                    'text': text,
                })
                lines.append(text)
            if duration > 0:
                state['progress'] = min(99.0, max(0.0, float(seg.end) / duration * 100.0))
            now = time.time()
            if now - last_write >= 0.35:
                write_state(args.out, state)
                last_write = now

        state['status'] = 'done'
        state['progress'] = 100.0
        state['message'] = 'Transcription poora ho gaya.'
        state['finished'] = time.time()
        with open(args.txt, 'w', encoding='utf-8') as f:
            f.write('\n'.join(lines) + ('\n' if lines else ''))
        write_state(args.out, state)
    except Exception as e:
        state['status'] = 'error'
        state['error'] = str(e) or e.__class__.__name__
        state['message'] = 'Error aa gaya.'
        try:
            write_state(args.out, state)
        except Exception:
            pass
        traceback.print_exc()
        sys.exit(1)


if __name__ == '__main__':
    main()
