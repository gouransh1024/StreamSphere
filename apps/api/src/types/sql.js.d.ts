declare module "sql.js" {
  export interface Statement {
    bind(values?: any[]): boolean;
    step(): boolean;
    getAsObject(params?: any[]): Record<string, any>;
    free(): boolean;
  }
  export interface Database {
    run(sql: string, params?: any[]): Database;
    prepare(sql: string): Statement;
    export(): Uint8Array;
    close(): void;
  }
  export interface SqlJsStatic {
    Database: new (data?: ArrayLike<number> | Buffer | null) => Database;
  }
  export default function initSqlJs(config?: any): Promise<SqlJsStatic>;
}
