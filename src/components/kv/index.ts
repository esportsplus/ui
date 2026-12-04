import rows from './rows';
import './scss/index.scss';


const kv: {
    rows: typeof rows
} = { rows };


export default kv;
export type { Row, RowsOptions } from './rows';
