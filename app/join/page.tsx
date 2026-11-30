import {T} from '../../lib/i18n';
import JoinForm from './join-form';
export default function Join(){return <section className="panel"><h1><T text={"Активация приглашения"}/></h1><p className="muted"><T text={"Перейдите по ссылке, введите свой email и пароль, затем подтвердите email."}/></p><JoinForm/></section>}
