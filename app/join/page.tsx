import {T} from '../../lib/i18n';
import JoinForm from './join-form';
export default function Join(){return <section className="panel"><h1><T text={"Активация приглашения"}/></h1><p className="muted"><T text={"Приглашение получает только сотрудник, добавленный руководителем. Сначала подтвердите email или телефон, затем активируйте доступ."}/></p><JoinForm/></section>}
