const database = new Promise((resolve, reject) => {
  const request = indexedDB.open("paperink", 1);
  request.onupgradeneeded = () => {
    for (const name of ["projects", "titles"])
      request.result.createObjectStore(name, { keyPath: "id" });
  };
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

async function transaction(mode, run) {
  const db = await database;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["projects", "titles"], mode);
    const result = run(tx.objectStore("projects"), tx.objectStore("titles"));
    tx.oncomplete = () => resolve(result?.result);
    tx.onabort = () => reject(tx.error);
  });
}
export const listDrafts = () =>
  transaction("readonly", (_, titles) => titles.getAll());
export const getDraft = (id) =>
  transaction("readonly", (projects) => projects.get(id));
export const saveDraft = (data) =>
  transaction("readwrite", (projects, titles) => {
    projects.put(data);
    titles.put({ id: data.id, name: data.name, updated: Date.now() });
  });
export const deleteDraft = (id) =>
  transaction("readwrite", (projects, titles) => {
    projects.delete(id);
    titles.delete(id);
  });
