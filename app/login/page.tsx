import {T} from '../../lib/i18n';
import LoginForm from './login-form';
export default function Login(){return <section className="panel"><h1><T text={"Вход в StandEL Time"}/></h1><p className="muted"><T text={"Войти могут только приглашённые сотрудники StandEL AB. Для обычного входа используйте пароль. При первой активации или восстановлении пароля потребуется код подтверждения."}/></p><LoginForm/></section>}
