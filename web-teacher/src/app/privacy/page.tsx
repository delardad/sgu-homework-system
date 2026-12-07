'use client';

import { ArrowLeft, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '@/components/auth-provider';
import { BrandLogo } from '@/components/brand-logo';

export default function PrivacyPage() {
  const { user, isReady } = useAuth();
  const backHref = isReady && user ? '/homeworks' : '/login';
  const backLabel =
    isReady && user ? 'Вернуться в кабинет' : 'Вернуться ко входу';

  return (
    <div className="min-h-screen bg-[#F7F8FA] px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <BrandLogo />
          <Link
            href={backHref}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-[#0F172A] shadow-xs transition hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4 text-[#526071]" />
            <span>{backLabel}</span>
          </Link>
        </div>

        <article className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs sm:p-8">
          <div className="mb-6 flex items-start gap-3 border-b border-slate-100 pb-5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EEF4FF] text-[#2563EB]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-[#0F172A] sm:text-2xl">
                Политика обработки персональных данных
              </h1>
              <p className="mt-1 text-sm text-[#64748B]">
                В соответствии с Федеральным законом от 27.07.2006 № 152-ФЗ «О
                персональных данных» (в редакции, действующей с 1 июля 2025 г.)
              </p>
            </div>
          </div>

          <div className="space-y-6 text-sm leading-relaxed text-[#0F172A]">
            <section>
              <h2 className="mb-2 text-base font-semibold text-[#1E3A8A]">
                1. Общие положения
              </h2>
              <p className="text-[#526071]">
                Настоящая Политика определяет порядок обработки и защиты
                персональных данных пользователей информационной системы
                «Учебный дневник: ДЗ и расписание», используемой в учебном
                процессе Университетского экономико-технологического колледжа
                (УЭТК). Подтверждая согласие при первом входе в систему,
                пользователь принимает условия настоящей Политики.
              </p>
            </section>

            <section>
              <h2 className="mb-2 text-base font-semibold text-[#1E3A8A]">
                2. Какие персональные данные обрабатываются
              </h2>
              <ul className="list-disc space-y-1.5 pl-5 text-[#526071]">
                <li>
                  <strong className="text-[#0F172A]">Учётные данные:</strong>{' '}
                  фамилия, имя, отчество (ФИО), логин учётной записи и роль
                  (студент, преподаватель, администратор).
                </li>
                <li>
                  <strong className="text-[#0F172A]">Сведения об обучении:</strong>{' '}
                  наименование учебной группы и курса, закреплённые учебные
                  дисциплины и расписание занятий.
                </li>
                <li>
                  <strong className="text-[#0F172A]">Учебные работы:</strong>{' '}
                  тексты ответов и ссылки на выполненные домашние задания,
                  выставленные оценки по 5-балльной шкале, комментарии
                  преподавателей и внутренние учебные уведомления.
                </li>
                <li>
                  <strong className="text-[#0F172A]">Фиксация согласия:</strong>{' '}
                  дата и время подтверждения согласия на обработку персональных
                  данных.
                </li>
              </ul>
            </section>

            <section>
              <h2 className="mb-2 text-base font-semibold text-[#1E3A8A]">
                3. Цели обработки персональных данных
              </h2>
              <ul className="list-disc space-y-1.5 pl-5 text-[#526071]">
                <li>
                  Идентификация студентов, преподавателей и администраторов при
                  входе в информационную систему.
                </li>
                <li>
                  Выдача, приём, проверка и оценивание домашних заданий по
                  учебным дисциплинам.
                </li>
                <li>
                  Ведение актуального расписания занятий учебных групп и
                  отображение внутренних уведомлений об изменениях.
                </li>
              </ul>
            </section>

            <section>
              <h2 className="mb-2 text-base font-semibold text-[#1E3A8A]">
                4. Локальное хранение на территории РФ и безопасность
              </h2>
              <p className="text-[#526071]">
                Хранение, запись, систематизация и накопление персональных данных
                осуществляются исключительно на локальных ресурсах и серверах,
                расположенных на территории Российской Федерации (в базе данных
                PostgreSQL). Система не использует зарубежные сервисы аналитики,
                внешние библиотеки шрифтов, сторонние трекеры, иностранные
                серверы доставки контента и зарубежные мессенджеры для передачи
                персональных данных.
              </p>
              <p className="mt-2 text-[#526071]">
                Пароли пользователей хранятся исключительно в виде необратимых
                криптографических хэшей (bcrypt). Доступ к данным строго
                разграничен по ролевой модели (RBAC) с использованием подписанных
                JWT-токенов.
              </p>
            </section>

            <section>
              <h2 className="mb-2 text-base font-semibold text-[#1E3A8A]">
                5. Сроки хранения и порядок удаления данных
              </h2>
              <p className="text-[#526071]">
                Персональные данные обрабатываются в течение всего периода
                обучения или трудовой деятельности пользователя в колледже.
                Пользователь вправе отозвать согласие или запросить удаление
                учётной записи и связанных данных, обратившись к администратору
                информационной системы учебного заведения. При удалении учётной
                записи связанные ответы на домашние задания и уведомления
                удаляются автоматически в соответствии с каскадными правилами
                базы данных.
              </p>
            </section>

            <section>
              <h2 className="mb-2 text-base font-semibold text-[#1E3A8A]">
                6. Контакты лица, ответственного за обработку персональных данных
              </h2>
              <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 text-[#526071]">
                <p className="font-semibold text-[#0F172A]">
                  Оператор: Университетский экономико-технологический колледж
                  (УЭТК ФГБОУ ВО «СГУ»)
                </p>
                <ul className="mt-2 space-y-1">
                  <li>
                    <strong className="text-[#0F172A]">
                      Ответственное лицо:
                    </strong>{' '}
                    администратор информационной системы / ответственный по
                    защите персональных данных УЭТК СГУ
                  </li>
                  <li>
                    <strong className="text-[#0F172A]">Адрес приёма обращений:</strong>{' '}
                    354000, Краснодарский край, г. Сочи, ул. Политехническая, д. 7,
                    каб. администратора ИС
                  </li>
                  <li>
                    <strong className="text-[#0F172A]">
                      Электронная почта:
                    </strong>{' '}
                    uetk-privacy@sgu-college.ru
                  </li>
                  <li>
                    <strong className="text-[#0F172A]">Телефон:</strong> +7 (862)
                    264-85-00 (добавочный 104, пн–пт 09:00–17:00 МСК)
                  </li>
                </ul>
                <p className="mt-2.5 text-xs text-[#64748B]">
                  Порядок запроса на удаление или уточнение ПДн: направьте
                  заявление с указанием ФИО, логина и учебной группы (при наличии)
                  на указанный адрес электронной почты или лично администратору
                  ИС. Обращение рассматривается в срок до 10 рабочих дней.
                </p>
              </div>
            </section>
          </div>
        </article>
      </div>
    </div>
  );
}
