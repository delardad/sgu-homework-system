/**
 * Встроенный экран «Политика конфиденциальности» (152-ФЗ).
 * Зачем: информирует студента о составе, целях и локальном хранении персональных данных в РФ.
 */
import { ArrowLeft, ShieldCheck } from 'lucide-react';

interface PrivacyScreenProps {
  onBack: () => void;
}

export function PrivacyScreen({ onBack }: PrivacyScreenProps) {
  return (
    <div className="flex min-h-full flex-col bg-[#F5F7FA]">
      <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-slate-200/80 bg-white/95 px-4 py-3 backdrop-blur-md">
        <button
          type="button"
          onClick={onBack}
          aria-label="Назад"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200/80 bg-[#F8FAFC] text-[#0F172A] transition active:scale-95 hover:bg-slate-100"
        >
          <ArrowLeft className="h-4.5 w-4.5" />
        </button>
        <div className="min-w-0">
          <h1 className="truncate text-base font-semibold text-[#0F172A]">
            Политика конфиденциальности
          </h1>
          <p className="truncate text-xs text-[#64748B]">
            Обработка персональных данных (152-ФЗ)
          </p>
        </div>
      </header>

      <div className="flex-1 space-y-4 p-4">
        <div className="rounded-3xl border border-slate-200/85 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center gap-2.5 border-b border-slate-100 pb-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EEF4FF] text-[#2563EB]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <p className="text-xs leading-snug text-[#526071]">
              В соответствии с Федеральным законом № 152-ФЗ «О персональных
              данных» (включая поправки с 1 июля 2025 г.)
            </p>
          </div>

          <div className="space-y-4 text-xs leading-relaxed text-[#526071]">
            <section>
              <h2 className="mb-1 text-sm font-semibold text-[#1E3A8A]">
                1. Общие положения
              </h2>
              <p>
                Мобильное приложение «Учебный дневник» предназначено для
                просмотра расписания занятий, получения домашних заданий и
                отправки ответов на проверку студентами УЭТК.
              </p>
            </section>

            <section>
              <h2 className="mb-1 text-sm font-semibold text-[#1E3A8A]">
                2. Состав обрабатываемых данных
              </h2>
              <ul className="list-disc space-y-1 pl-4">
                <li>ФИО, логин учётной записи, учебная группа и курс;</li>
                <li>
                  Ответы и ссылки на выполненные задания, оценки (2–5) и
                  комментарии преподавателей;
                </li>
                <li>
                  Дата и время подтверждения согласия на обработку персональных
                  данных.
                </li>
              </ul>
            </section>

            <section>
              <h2 className="mb-1 text-sm font-semibold text-[#1E3A8A]">
                3. Локальное хранение в РФ и отсутствие зарубежных сервисов
              </h2>
              <p>
                Данные хранятся исключительно на серверах и в базе данных
                PostgreSQL на территории Российской Федерации. Приложение не
                использует зарубежные сервисы аналитики, внешние библиотеки
                шрифтов, иностранные серверы доставки контента и зарубежные
                мессенджеры.
              </p>
            </section>

            <section>
              <h2 className="mb-1 text-sm font-semibold text-[#1E3A8A]">
                4. Защита данных и удаление
              </h2>
              <p>
                Пароли хранятся в виде криптографических хэшей (bcrypt). На
                устройстве сохраняются только авторизационные токены и кэш
                дневника в локальном хранилище приложения. Для удаления учётной
                записи или отзыва согласия обратитесь к администратору учебного
                заведения.
              </p>
            </section>

            <section>
              <h2 className="mb-1 text-sm font-semibold text-[#1E3A8A]">
                5. Контакты лица, ответственного за обработку персональных данных
              </h2>
              <div className="space-y-1 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3">
                <p className="font-semibold text-[#0F172A]">
                  Оператор: УЭТК ФГБОУ ВО «СГУ»
                </p>
                <p>
                  <strong className="text-[#0F172A]">Ответственный:</strong>{' '}
                  администратор ИС / ответственный за обработку ПДн УЭТК СГУ
                </p>
                <p>
                  <strong className="text-[#0F172A]">Адрес:</strong> 354000, г.
                  Сочи, ул. Политехническая, д. 7, каб. администратора ИС
                </p>
                <p>
                  <strong className="text-[#0F172A]">Почта:</strong>{' '}
                  uetk-privacy@sgu-college.ru
                </p>
                <p>
                  <strong className="text-[#0F172A]">Телефон:</strong> +7 (862)
                  264-85-00 (доб. 104, пн–пт 09:00–17:00 МСК)
                </p>
                <p className="pt-1 text-[11px] text-[#64748B]">
                  Запрос на удаление или уточнение ПДн с указанием ФИО и логина
                  рассматривается в срок до 10 рабочих дней.
                </p>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
