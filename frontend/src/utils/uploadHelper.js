export const MAX_FILE_BYTES = 50 * 1024 * 1024; // 50 MB
export const MAX_FILES_PER_MESSAGE = 10;

export function validatePendingFiles(fileList, existingCount = 0) {
  const incoming = Array.from(fileList || []);
  const valid = [];
  const errors = [];
  let remainingSlots = Math.max(0, MAX_FILES_PER_MESSAGE - existingCount);

  for (const file of incoming) {
    if (!file) continue;
    if (file.size === 0) {
      errors.push(`"${file.name}" is empty (0 bytes) and cannot be uploaded.`);
      continue;
    }
    if (file.size > MAX_FILE_BYTES) {
      errors.push(`"${file.name}" exceeds the 50 MB limit.`);
      continue;
    }
    if (remainingSlots <= 0) {
      errors.push(`Maximum ${MAX_FILES_PER_MESSAGE} files per message allowed.`);
      break;
    }
    valid.push(file);
    remainingSlots--;
  }

  return { valid, errors };
}

export function uploadFileWithProgress(file, token, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const formData = new FormData();
    formData.append('file', file);

    xhr.open('POST', '/api/upload');
    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && typeof onProgress === 'function') {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      try {
        const json = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(json);
        } else {
          reject(new Error(json.error || `Upload failed (${xhr.status})`));
        }
      } catch {
        reject(new Error(`Upload failed (${xhr.status})`));
      }
    };

    xhr.onerror = () => reject(new Error(`Network error while uploading "${file.name}"`));
    xhr.onabort = () => reject(new Error(`Upload cancelled for "${file.name}"`));
    xhr.send(formData);
  });
}
