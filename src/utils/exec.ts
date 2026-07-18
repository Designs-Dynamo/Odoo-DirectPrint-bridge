import { exec } from 'child_process';
import { logger } from './logger';

export function execPromise(command: string, options: { cwd?: string; env?: NodeJS.ProcessEnv } = {}): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    logger.debug(`Executing command: ${command}`);
    exec(command, options, (error, stdout, stderr) => {
      if (error) {
        logger.error(`Command execution failed: ${command}`, { error, stderr });
        reject(error);
      } else {
        resolve({ stdout, stderr });
      }
    });
  });
}
