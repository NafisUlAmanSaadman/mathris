import type { IRepository } from './repository';

let activeRepository: IRepository | null = null;

export function setRepository(repository: IRepository): void {
  activeRepository = repository;
}

export function getRepository(): IRepository {
  if (!activeRepository) {
    throw new Error('The data repository has not been initialized.');
  }
  return activeRepository;
}
