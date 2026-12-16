// Language switch for the map. The page is written in Russian; every text node is translated on the
// fly (exact phrases first, then patterns with numbers and place names), so the rendering code stays
// as it is. Place names (zones, villages, districts) are proper nouns and stay unchanged.
const I18N = (() => {
  const N = '([\\d\\u00a0 ]+(?:,\\d+)?)';
  const P = (ru, tg, en) => [ru, { tg, en }];

  const EXACT = new Map([
    P('Где в Душанбе есть вода, а где её нет. Прямо сейчас, по каждому кварталу.', 'Дар Душанбе куҷо об ҳаст ва куҷо нест. Ҳозир, дар ҳар маҳалла.', 'Where Dushanbe has water and where it does not. Right now, block by block.'),
    P('Душанбе', 'Душанбе', 'Dushanbe'),
    P('вт 16 декабря', 'сш, 16 декабр', 'Tue, 16 December'),
    P('Сейчас', 'Ҳозир', 'Now'), P('Вода и деньги', 'Об ва пул', 'Water and money'), P('Кишлаки', 'Деҳаҳо', 'Villages'),
    P('Фирдавси', 'Фирдавсӣ', 'Firdavsi'), P('Шохмансур', 'Шоҳмансур', 'Shohmansur'), P('Исмоили Сомони', 'Исмоили Сомонӣ', 'Ismoili Somoni'), P('Сино', 'Сино', 'Sino'),
    P('Весь город', 'Тамоми шаҳр', 'Whole city'),
    P('Все проблемы', 'Ҳамаи мушкилҳо', 'All problems'), P('Без воды', 'Бе об', 'No water'), P('Напор и утечки', 'Фишор ва обравӣ', 'Pressure and leaks'),
    P('Работы', 'Корҳо', 'Works'), P('Решено за сутки', 'Дар як шабонарӯз ҳал шуд', 'Solved today'),
    P('Нет воды', 'Об нест', 'No water'), P('нет воды', 'об нест', 'no water'),
    P('Кипятите воду', 'Обро ҷӯшонед', 'Boil water'), P('кипятите воду', 'обро ҷӯшонед', 'boil water'),
    P('Ночная утечка', 'Обравии шабона', 'Night leak'), P('Слабый напор', 'Фишори паст', 'Low pressure'), P('слабый напор', 'фишори паст', 'low pressure'),
    P('Плановый ремонт', 'Таъмири нақшавӣ', 'Planned repair'), P('плановый ремонт', 'таъмири нақшавӣ', 'planned repair'),
    P('Вода бьёт из-под асфальта', 'Об аз зери асфалт мебарояд', 'Water gushing from the asphalt'), P('вода бьёт из-под асфальта', 'об аз зери асфалт мебарояд', 'water gushing from the asphalt'),
    P('бьёт из-под асфальта', 'аз зери асфалт мебарояд', 'gushes from the asphalt'),
    P('Вечером слабый напор', 'Бегоҳ фишор паст', 'Low pressure in the evening'), P('вечером слабый напор', 'бегоҳ фишор паст', 'low pressure in the evening'),
    P('Плановое отключение', 'Қатъи нақшавӣ', 'Planned shutdown'), P('Мутная вода', 'Оби лой', 'Cloudy water'), P('Течёт на улице', 'Дар кӯча об мерезад', 'Leak in the street'),
    P('Нет света на станции', 'Дар истгоҳ барқ нест', 'No power at the plant'), P('Сель повредил трубу', 'Сел қубурро вайрон кард', 'A mudflow broke a pipe'),
    P('третий день', 'рӯзи сеюм', 'third day'), P('сегодня 22:00–06:00', 'имрӯз 22:00–06:00', 'today 22:00–06:00'), P('после 19:00', 'баъд аз 19:00', 'after 19:00'),
    P('из бота', 'аз бот', 'from the bot'),
    P('Нажмите строку в списке или зону на карте, чтобы открыть происшествие и что с ним делать.', 'Сатрро дар рӯйхат ё минтақаро дар харита пахш кунед, то ҳодиса ва чӣ кор кардан бо онро бинед.', 'Click a row or a zone on the map to open the problem and what to do about it.'),
    P('Кварталы, улицы и бассейн самотечной станции из OpenStreetMap. Трубы проложены по улицам моделью: схема сети Водоканала закрыта. Цифры по кварталам демо. Тариф для населения 1,93 + 0,67 = 2,60 сомони за м³ и перечень КПЭ с okd.tj. Четыре водозабора на 557 тыс. м³ в сутки (диссертация ТТУ). Сингапур 142 л на человека (PUB, 2024).',
      'Маҳаллаҳо, кӯчаҳо ва ҳавзи истгоҳ аз OpenStreetMap. Қубурҳо аз рӯи кӯчаҳо бо модел кашида шудаанд: нақшаи шабакаи Водоканал пӯшида аст. Рақамҳо дар маҳаллаҳо намунавӣ. Тарифа барои аҳолӣ 1,93 + 0,67 = 2,60 сомонӣ барои м³ ва рӯйхати НКС аз okd.tj. Чор обгир, 557 ҳазор м³ дар як шабонарӯз (рисолаи ДТТ). Сингапур 142 л ба як нафар (PUB, 2024).',
      'Blocks, streets and the plant catchment from OpenStreetMap. Pipes are modelled along the streets: the utility keeps its network map closed. Block figures are a demo. Household tariff 1.93 + 0.67 = 2.60 somoni per m³ and the KPI list from okd.tj. Four intakes, 557 thousand m³ a day (TTU thesis). Singapore 142 L per person (PUB, 2024).'),
    P('воды нет или пить нельзя', 'об нест ё нӯшидан мумкин нест', 'no water or unsafe to drink'), P('вода есть, но проблема', 'об ҳаст, вале мушкил дорад', 'water on, but a problem'),
    P('плановые работы', 'корҳои нақшавӣ', 'planned works'), P('вода идёт', 'об меояд', 'water flowing'),
    P('Самотечная станция', 'Истгоҳи худҷараён', 'Gravity-fed plant'), P('вода из Варзобского канала', 'об аз канали Варзоб', 'water from the Varzob canal'),
    P('← Все проблемы', '← Ҳамаи мушкилҳо', '← All problems'), P('← Весь город', '← Тамоми шаҳр', '← Whole city'),
    P('бригада работает', 'бригада кор мекунад', 'crew at work'), P('вода пошла', 'об омад', 'water is back'), P('работы закончены', 'корҳо тамом шуданд', 'work finished'),
    P('Ход работ', 'Ҷараёни кор', 'Work log'), P('Жители прислали', 'Сокинон фиристоданд', 'Sent by residents'), P('без комментария', 'бе шарҳ', 'no comment'), P('Без комментария', 'Бе шарҳ', 'No comment'), P('прислал', 'фиристод', 'sent by'), P('решено', 'ҳал шуд', 'solved'), P('зона', 'минтақа', 'zone'),
    P('Другая проблема', 'Мушкили дигар', 'Another problem'), P('другая проблема', 'мушкили дигар', 'another problem'),
    P('течёт на улице', 'дар кӯча об мерезад', 'a leak in the street'), P('мутная вода', 'оби лой', 'cloudy water'),
    P('Как только житель пожалуется в боте, счётчик покажет падение давления или диспетчер примет звонок, проблема появится здесь и на карте.', 'Вақте ки сокин дар бот шикоят кунад, ҳисобкунак пастшавии фишорро нишон диҳад ё диспетчер зангро қабул кунад, мушкил дар ин ҷо ва дар харита пайдо мешавад.', 'As soon as a resident complains in the bot, a meter shows a pressure drop or the dispatcher takes a call, the problem shows up here and on the map.'),
    P('бригада на месте', 'бригада дар ҷой', 'crew on site'), P('назвали срок', 'мӯҳлатро гуфтанд', 'gave a time'),
    P('нашли поломку', 'вайрониро ёфтанд', 'found the fault'), P('наряд выдан', 'супориш дода шуд', 'job assigned'),
    P('фото до работ', 'акс пеш аз кор', 'photo before work'), P('фото с места', 'акс аз ҷой', 'photo from the site'),
    P('заметка диспетчеру', 'қайд ба диспетчер', 'note to the dispatcher'), P('голосовое диспетчеру', 'паёми овозӣ ба диспетчер', 'voice note to the dispatcher'),
    P('фото после работ', 'акс баъд аз кор', 'photo after work'), P('диспетчер принял работу', 'диспетчер корро қабул кард', 'dispatcher accepted the work'),
    P('диспетчер вернул работу', 'диспетчер корро баргардонд', 'dispatcher sent the work back'),
    P('диспетчер ответил жителям в боте', 'диспетчер ба сокинон дар бот ҷавоб дод', 'the dispatcher answered residents in the bot'),
    P('бригада отложила работу', 'бригада корро мавқуф гузошт', 'the crew put the work on hold'),
    P('бригада продолжила работу', 'бригада корро идома дод', 'the crew went back to work'),
    P('бригада попросила перекрыть узел', 'бригада хоҳиш кард, ки гиреҳро банданд', 'the crew asked for a valve to be shut'),
    P('узел перекрыт', 'гиреҳ баста шуд', 'the valve is shut'),
    P('жители: воды нет, наряд снова открыт', 'сокинон: об нест, супориш боз кушода шуд', 'residents: still no water, job reopened'),
    P('по счётчику давления', 'аз рӯи ҳисобкунаки фишор', 'from a pressure meter'), P('со звонка', 'аз занг', 'from a phone call'), P('нашла бригада', 'бригада ёфт', 'found by a crew'),
    P('новая заявка', 'дархости нав', 'new case'),
    P('Заявку открыл счётчик давления на ветке, ещё до жалоб жителей.', 'Дархостро ҳисобкунаки фишор дар шоха кушод, пеш аз шикояти сокинон.', 'A pressure meter on the branch opened this case before any resident complained.'),
    P('Поломку нашла бригада сама и прислала фото.', 'Вайрониро бригада худаш ёфт ва акс фиристод.', 'A crew found the fault itself and sent a photo.'),
    P('Бригада на месте и ищет причину.', 'Бригада дар ҷой аст ва сабабро меҷӯяд.', 'The crew is on site looking for the cause.'),
    P('Перекрыт один дом вокруг места работ.', 'Дар атрофи ҷои кор як хона баста шуд.', 'One building around the work site is shut off.'),
    P('Перекрыт квартал вокруг места работ.', 'Дар атрофи ҷои кор маҳалла баста шуд.', 'The block around the work site is shut off.'),
    P('Перекрыта улица вокруг места работ.', 'Дар атрофи ҷои кор кӯча баста шуд.', 'The street around the work site is shut off.'),
    P('Бригада прислала фото после работ, диспетчер проверяет и закроет заявку.', 'Бригада акси баъд аз корро фиристод, диспетчер месанҷад ва дархостро мепӯшад.', 'The crew sent a photo after the work; the dispatcher is checking it and will close the case.'),
    P('Наряд у бригады в боте. Когда бригадир отметится на месте, здесь появятся зона работ, причина и срок.', 'Супориш дар бот назди бригада аст. Вақте ки сардори бригада дар ҷой қайд гузорад, дар ин ҷо минтақаи кор, сабаб ва мӯҳлат пайдо мешаванд.', 'The crew has the job in the bot. Once the crew lead marks arrival, the work zone, cause and time appear here.'),
    P('Диспетчер видит заявку и отправит бригаду.', 'Диспетчер дархостро мебинад ва бригада мефиристад.', 'The dispatcher sees the case and will send a crew.'),
    P('порыв трубы', 'қубур кафид', 'a burst pipe'), P('течь на стыке или задвижке', 'обравӣ дар пайвандгоҳ ё задвижка', 'a leak at a joint or valve'),
    P('засор', 'қубур баста шуд', 'a blockage'), P('встал насос', 'насос истод', 'a pump stopped'), P('нет света на насосной', 'дар насосхона барқ нест', 'no power at the pump station'),
    P('трубу повредили при раскопке', 'ҳангоми кофтан қубурро вайрон карданд', 'a pipe hit during digging'), P('другая поломка', 'вайронии дигар', 'another fault'),
    P('Открыть экран диспетчера', 'Экрани диспетчерро кушодан', 'Open the dispatcher screen'), P('Зоны', 'Минтақаҳо', 'Zones'),
    P('В', 'Дар', 'In'),
    P('нет воды. Одна закрытая задвижка перекрыла всю ветку.', 'об нест. Як задвижкаи пӯшида тамоми шохаро баст.', 'have no water. One closed valve has cut off the whole branch.'),
    P('Станция работает, соседние кварталы воду получают, значит дело в ветке. 26 жалоб с 06:14, за задвижкой 7\u00a0920 семей. Вода ориентировочно к 10:00.', 'Истгоҳ кор мекунад, маҳаллаҳои ҳамсоя об мегиранд, пас мушкил дар шоха аст. Аз 06:14 26 шикоят, паси задвижка 7\u00a0920 оила. Об тахминан то соати 10:00.', 'The plant runs and the neighbouring blocks get water, so the fault is in the branch. 26 complaints since 06:14, 7\u00a0920 families behind the valve. Water expected around 10:00.'),
    P('Отправить бригаду к задвижке', 'Бригадаро ба задвижка фиристодан', 'Send a crew to the valve'), P('Подвезти воду', 'Об овардан', 'Bring water by truck'),
    P('Вечерняя вода: за 30 минут', 'Оби бегоҳӣ: дар 30 дақиқа', 'Evening water: in 30 minutes'), P('Проверить свет на станции', 'Барқро дар истгоҳ санҷидан', 'Check power at the plant'),
    P('Взять пробу воды', 'Намунаи об гирифтан', 'Take a water sample'), P('Диагностика сети', 'Ташхиси шабака', 'Network check'), P('подача в норме', 'додани об муқаррарӣ', 'supply normal'),
    P('Давление на выходе', 'Фишор дар баромад', 'Outlet pressure'), P('Давление за задвижкой', 'Фишор паси задвижка', 'Pressure behind the valve'), P('Электричество', 'Барқ', 'Power'),
    P('без отключений', 'бе қатъ', 'no outages'), P('Хлор на выходе', 'Хлор дар баромад', 'Chlorine at the outlet'), P('Журнал', 'Дафтар', 'Log'),
    P('Первая жалоба из бота: «воды нет»', 'Шикояти аввал аз бот: «об нест»', 'First complaint from the bot: "no water"'), P('Датчик за задвижкой: давление 0 бар', 'Датчик паси задвижка: фишор 0 бар', 'Sensor behind the valve: 0 bar'),
    P('Самотечная станция: подача по графику', 'Истгоҳ: об аз рӯи ҷадвал', 'Plant: supply on schedule'), P('задвижка закрыта', 'задвижка пӯшида', 'valve closed'),
    P('сейчас', 'ҳозир', 'now'), P('вода по графику', 'об аз рӯи ҷадвал', 'scheduled water'), P('вода была на самом деле', 'об воқеан буд', 'water actually delivered'),
    P('Бригада Б-3 в пути', 'Бригадаи Б-3 дар роҳ', 'Crew B-3 on the way'), P('Бригада Б-3 выехала', 'Бригадаи Б-3 баромад', 'Crew B-3 has left'),
    P('. После прорыва трубы вода мутная и почти без хлора.', '. Баъд аз кафидани қубур об лой ва қариб бе хлор аст.', '. After a pipe burst the water is cloudy and has almost no chlorine.'),
    P('Мутность 4,8 NTU при норме до 2,6, свободный хлор 0,1 мг/л при норме 0,3–0,5. Остальные точки отбора в норме.', 'Лойолудӣ 4,8 NTU, меъёр то 2,6; хлори озод 0,1 мг/л, меъёр 0,3–0,5. Нуқтаҳои дигар муқаррарӣ.', 'Turbidity 4.8 NTU against a limit of 2.6, free chlorine 0.1 mg/L against 0.3–0.5. Other sampling points are fine.'),
    P('Школы и больницы в зоне', 'Мактабҳо ва беморхонаҳо дар минтақа', 'Schools and hospitals in the zone'), P('Сели и паводки', 'Селҳо ва обхезиҳо', 'Mudflows and floods'),
    P('Точки отбора проб', 'Нуқтаҳои гирифтани намуна', 'Sampling points'), P('сегодня, 08:30', 'имрӯз, 08:30', 'today, 08:30'),
    P('82 и 92 мкр, после прорыва', '82 ва 92 мкр, баъд аз кафидан', '82 and 92 mkr, after the burst'), P('в норме', 'муқаррарӣ', 'normal'),
    P('. Предупреждение можно снимать.', '. Огоҳиро бекор кардан мумкин.', '. The warning can be lifted.'),
    P('Так же работают карты «кипятите воду» в Торонто и Толидо: зона, точки проб, предупреждение снимают только после повторной пробы.', 'Харитаҳои «обро ҷӯшонед» дар Торонто ва Толидо ҳамин тавр кор мекунанд: минтақа, нуқтаҳои намуна, огоҳӣ танҳо баъд аз намунаи такрорӣ бекор мешавад.', 'Boil-water maps in Toronto and Toledo work the same way: zone, sampling points, and the warning is lifted only after a second sample.'),
    P('Снять «кипятите воду»', '«Обро ҷӯшонед»-ро бекор кардан', 'Lift the boil-water notice'), P('Лаборатория, 14:10', 'Лаборатория, 14:10', 'Lab, 14:10'),
    P('Повторная проба: хлор 0,36 мг/л, мутность 1,2 NTU. В норме.', 'Намунаи такрорӣ: хлор 0,36 мг/л, лойолудӣ 1,2 NTU. Муқаррарӣ.', 'Second sample: chlorine 0.36 mg/L, turbidity 1.2 NTU. Normal.'),
    P('В 3 часа ночи', 'Соати 3-и шаб', 'At 3 a.m.'), P('тратит почти столько же воды, сколько днём.', 'қариб ҳамон қадар об сарф мекунад, ки рӯзона.', 'uses almost as much water as in the day.'),
    P('С 02:00 до 04:00 город спит, и расход падает в 4–5 раз. Здесь он упал на 6%. Так утечку под землёй ищут в Копенгагене: по ночному минимуму.', 'Аз 02:00 то 04:00 шаҳр хоб аст ва сарф 4–5 маротиба кам мешавад. Ин ҷо танҳо 6% кам шуд. Дар Копенгаген обравии зеризаминиро ҳамин тавр меёбанд: аз рӯи камтарин сарфи шабона.', 'From 02:00 to 04:00 the city sleeps and use drops 4–5 times. Here it fell by 6%. Copenhagen finds underground leaks the same way, by the night minimum.'),
    P('Отправить слухачей в 91 мкр', 'Шунавандаҳоро ба 91 мкр фиристодан', 'Send leak listeners to 91 mkr'), P('Цена этой утечки', 'Нархи ин обравӣ', 'Cost of this leak'),
    P('Квартиры без счётчика', 'Хонадонҳои бе ҳисобкунак', 'Flats without a meter'), P('Ночной расход к дневному', 'Сарфи шаб нисбат ба рӯз', 'Night use to day use'),
    P('Куда уходит вода за сутки', 'Об дар як шабонарӯз куҷо меравад', 'Where a day of water goes'), P('Из каждых 100 кубометров, поданных станцией', 'Аз ҳар 100 метри мукааб, ки истгоҳ медиҳад', 'Out of every 100 cubic metres the plant sends'),
    P('оплачено', 'пардохт шуд', 'paid'), P('дошло до кранов, не оплачено', 'то ҷӯмрак расид, пардохт нашуд', 'reached taps, unpaid'), P('ушло в землю', 'ба замин рафт', 'lost underground'),
    P('теряет город за сутки', 'шаҳр дар як шабонарӯз гум мекунад', 'the city loses a day'), P('Слухачи выедут в 23:00', 'Шунавандаҳо соати 23:00 мебароянд', 'Listeners go out at 23:00'),
    P('Заявка бригаде поиска утечек', 'Дархост ба бригадаи ёфтани обравӣ', 'Request to the leak search crew'),
    P('91 мкр, ночной расход 41 м³/ч при норме 9. Пройти с акустическим прибором улицы вокруг квартала, начать в 23:00.', '91 мкр, сарфи шабона 41 м³/с, меъёр 9. Кӯчаҳои атрофи маҳалларо бо асбоби акустикӣ гузаштан, аз соати 23:00.', '91 mkr, night use 41 m³/h against 9. Walk the streets around the block with an acoustic device, start at 23:00.'),
    P('выше 5 этажа', 'аз ошёнаи 5 боло', 'above the 5th floor'),
    P('Это концы самой длинной трубы от станции. Вечером, когда весь город открывает краны, давления на них не хватает. 12 жалоб за три дня, все после 18:00.', 'Инҳо охири дарозтарин қубур аз истгоҳ ҳастанд. Бегоҳ, вақте ки тамоми шаҳр ҷӯмракро мекушояд, фишор намерасад. Дар се рӯз 12 шикоят, ҳама баъд аз 18:00.', 'These are the far ends of the longest pipe from the plant. In the evening, when the whole city opens its taps, the pressure is not enough. 12 complaints in three days, all after 18:00.'),
    P('Насос подкачки на ночь', 'Насоси иловагӣ барои шаб', 'Booster pump for the night'), P('Написать жителям верхних этажей', 'Ба сокинони ошёнаҳои боло навиштан', 'Message the upper floors'),
    P('Заявка в службу сетей', 'Дархост ба хадамоти шабака', 'Request to the network service'),
    P('Поставить передвижной насос у Хуснообод на время вечерней подачи, 18:00–22:00.', 'Насоси сайёрро дар назди Хуснообод барои оби бегоҳӣ гузоштан, 18:00–22:00.', 'Put a mobile pump at Khusnoobod for the evening supply, 18:00–22:00.'),
    P('Сообщение в боте', 'Паём дар бот', 'Bot message'),
    P('Вечером вода на верхних этажах может пропадать. Наберите запас до 18:00. Мы ставим насос подкачки.', 'Бегоҳ дар ошёнаҳои боло об метавонад нарасад. То соати 18:00 захира гиред. Мо насоси иловагӣ мегузорем.', 'In the evening the upper floors may lose water. Store some before 18:00. We are putting in a booster pump.'),
    P('Сегодня с 22:00 до 06:00 в', 'Имрӯз аз 22:00 то 06:00 дар', 'Tonight from 22:00 to 06:00'), P('46 и 61 мкр', '46 ва 61 мкр', '46 and 61 mkr'),
    P('отключат воду: замена задвижки.', 'об қатъ мешавад: задвижка иваз мешавад.', 'the water goes off: a valve is being replaced.'),
    P('Плановые работы раньше объявляли в новостях списком улиц. Здесь жители сами получают сообщение по своему дому, а утром бот спрашивает, пошла ли вода.', 'Пештар корҳои нақшавиро дар хабарҳо бо рӯйхати кӯчаҳо эълон мекарданд. Ин ҷо ҳар сокин паёмро барои хонаи худ мегирад, саҳар бот мепурсад, ки об омад ё не.', 'Planned works used to be announced on the news as a list of streets. Here each resident gets a message about their own building, and in the morning the bot asks if the water is back.'),
    P('Предупредить жителей', 'Сокинонро огоҳ кардан', 'Warn residents'), P('Утром спросить «вода есть?»', 'Саҳар пурсидан «об ҳаст?»', 'Ask "water on?" in the morning'),
    P('Сообщение в боте, 46 и 61 мкр', 'Паём дар бот, 46 ва 61 мкр', 'Bot message, 46 and 61 mkr'),
    P('Сегодня с 22:00 до 06:00 воды не будет: меняем задвижку. Наберите запас вечером.', 'Имрӯз аз 22:00 то 06:00 об намешавад: задвижкаро иваз мекунем. Бегоҳ захира гиред.', 'No water tonight from 22:00 to 06:00: we are replacing a valve. Store some in the evening.'),
    P('Вопрос в боте в 06:30', 'Савол дар бот соати 06:30', 'Bot question at 06:30'), P('Вода пошла после ремонта? Нажмите «есть» или «нет».', 'Баъд аз таъмир об омад? «Ҳа» ё «не»-ро пахш кунед.', 'Is the water back after the repair? Tap "yes" or "no".'),
    P('Бот берёт точку с телефона, поэтому бригада едет к месту, а не к адресу из звонка. Видимую утечку искать не надо: ночной слухач тут не нужен.', 'Бот нуқтаро аз телефон мегирад, бинобар ин бригада ба худи ҷой меравад, на ба суроғае аз занг. Обравии намоёнро ҷустан лозим нест: шунавандаи шабона дар ин ҷо лозим нест.', 'The bot takes the spot from the phone, so the crew goes to the place, not to an address from a call. A visible leak needs no searching: no night listener here.'),
    P('Отправить бригаду к точке', 'Бригадаро ба нуқта фиристодан', 'Send a crew to the spot'), P('Ответить авторам фото', 'Ба муаллифони акс ҷавоб додан', 'Reply to the photo senders'),
    P('Заявка бригаде Б-7', 'Дархост ба бригадаи Б-7', 'Request to crew B-7'),
    P('Прорыв у тротуара, точка из бота с фото. Перекрыть участок, жителей предупредит бот.', 'Кафидан дар назди пиёдагард, нуқта аз бот бо акс. Қитъаро бастан, бот сокинонро огоҳ мекунад.', 'Burst by the pavement, spot from the bot with photos. Shut the section, the bot will warn residents.'),
    P('Спасибо, бригада Б-7 выехала. Вы увидите в боте, когда прорыв закроют.', 'Ташаккур, бригадаи Б-7 баромад. Дар бот мебинед, ки кай кафиданро мебанданд.', 'Thanks, crew B-7 has left. You will see in the bot when the burst is closed.'),
    P('падает напор', 'фишор паст мешавад', 'the pressure drops'),
    P('Жалобы приходят только с 19:00 до 22:00, утром всё в порядке. Так выглядит нехватка подачи в часы пик: трубе не хватает диаметра или насосу мощности.', 'Шикоятҳо танҳо аз 19:00 то 22:00 меоянд, саҳар ҳама чиз хуб аст. Норасоии об дар соатҳои серкор ҳамин хел аст: қутри қубур ё қуввати насос намерасад.', 'Complaints come only from 19:00 to 22:00, mornings are fine. That is what a peak-hour shortfall looks like: the pipe is too narrow or the pump too weak.'),
    P('Сравнить с соседними зонами', 'Бо минтақаҳои ҳамсоя муқоиса кардан', 'Compare with neighbouring zones'), P('Разбор по зонам', 'Таҳлил аз рӯи минтақаҳо', 'Zone breakdown'),
    P('В соседних зонах Шохмансура вечерних жалоб нет. Проверить задвижки на входе в эти три зоны.', 'Дар минтақаҳои ҳамсояи Шоҳмансур шикояти бегоҳӣ нест. Задвижкаҳоро дар даромади ин се минтақа санҷидан.', 'Neighbouring Shohmansur zones have no evening complaints. Check the valves at the entry to these three zones.'),
    P('все они на одной ветке', 'ҳамаашон дар як шоха', 'all on one branch'),
    P('Душанбе тратит', 'Душанбе сарф мекунад', 'Dushanbe uses'),
    P('Что получит житель в боте', 'Сокин дар бот чӣ мегирад', 'What a resident gets in the bot'), P('Квартальный отчёт КПЭ', 'Ҳисоботи семоҳаи НКС', 'Quarterly KPI report'),
    P('Ступенчатый тариф', 'Тарифаи зинагӣ', 'Tiered tariff'), P('Литры на человека в сутки', 'Литр ба як нафар дар шабонарӯз', 'Litres per person a day'),
    P('черта: Сингапур', 'хат: Сингапур', 'line: Singapore'), P('Свернуть', 'Пӯшидан', 'Collapse'),
    P('14 показателей Водоканала за ноябрь', '14 нишондиҳандаи Водоканал барои ноябр', '14 utility indicators for November'),
    P('их сейчас считают вручную раз в квартал', 'ҳоло онҳоро дар семоҳа як бор дастӣ ҳисоб мекунанд', 'today they are counted by hand once a quarter'),
    P('Непрерывность подачи', 'Бефосилагии об', 'Continuity of supply'), P('Качество воды', 'Сифати об', 'Water quality'), P('Недоходная вода', 'Оби бедаромад', 'Non-revenue water'),
    P('Энергоэффективность, вода', 'Самаранокии энергия, об', 'Energy efficiency, water'), P('нужны данные', 'маълумот лозим', 'data needed'),
    P('Энергоэффективность, стоки', 'Самаранокии энергия, обпарто', 'Energy efficiency, sewage'), P('Собираемость', 'Ҷамъоварии пардохт', 'Collection rate'),
    P('Покрытие расходов', 'Пӯшонидани хароҷот', 'Cost coverage'), P('Персонал', 'Кормандон', 'Staff'), P('Качество услуг', 'Сифати хизмат', 'Service quality'),
    P('Уровень измерения', 'Сатҳи ченкунӣ', 'Metering level'), P('Замена и возраст счётчиков', 'Ивази ҳисобкунакҳо ва синну соли онҳо', 'Meter replacement and age'),
    P('Охват абонентов', 'Фарогирии муштариён', 'Customer coverage'), P('Литры на человека со счётчиком', 'Литр ба як нафар бо ҳисобкунак', 'Litres per person with a meter'),
    P('Инфраструктурные потери', 'Талафоти инфрасохтор', 'Infrastructure losses'),
    P('Сообщение в боте, семья из 92 мкр', 'Паём дар бот, оила аз 92 мкр', 'Bot message, a family in 92 mkr'),
    P('Вчера ваша семья потратила 1,4 м³ воды. Это на 23% больше, чем у похожих семей в вашем доме. Больше всего ушло с 19 до 21 часа.', 'Дирӯз оилаи шумо 1,4 м³ об сарф кард. Ин 23% зиёдтар аз оилаҳои монанд дар хонаи шумост. Бештар аз соати 19 то 21 рафт.', 'Yesterday your family used 1.4 m³ of water. That is 23% more than similar families in your building. Most went between 19:00 and 21:00.'),
    P('Отчёт для руководства', 'Ҳисобот барои роҳбарият', 'Report for management'), P('Как в Пекине: цена растёт со ступенью', 'Мисли Пекин: нарх бо зина меафзояд', 'As in Beijing: the price rises by step'),
    P('Хатлон, Кулябский район', 'Хатлон, ноҳияи Кӯлоб', 'Khatlon, Kulob district'), P('Вокруг Куляба работают', 'Дар атрофи Кӯлоб кор мекунанд', 'Around Kulob'),
    P('Каждый день жители жмут в боте «вода есть» или «воды нет». Оператор кишлака получает деньги только за дни, когда вода была. Сломалось и не чинит — не получает.', 'Ҳар рӯз сокинон дар бот «об ҳаст» ё «об нест»-ро пахш мекунанд. Оператори деҳа танҳо барои рӯзҳое пул мегирад, ки об буд. Вайрон шуд ва таъмир накард — пул намегирад.', 'Every day residents tap "water on" or "no water" in the bot. The village operator is paid only for days with water. Broken and not fixed means not paid.'),
    P('Проба воды в кишлаках', 'Намунаи об дар деҳаҳо', 'Water samples in villages'), P('Дни с водой в ноябре', 'Рӯзҳои бо об дар ноябр', 'Days with water in November'),
    P('подтверждено жителями', 'сокинон тасдиқ карданд', 'confirmed by residents'), P('Выплаты за ноябрь отправлены', 'Пардохтҳо барои ноябр фиристода шуданд', 'November payments sent'),
    P('Выплаты за ноябрь', 'Пардохтҳо барои ноябр', 'November payments'),
    P('всё спокойно', 'ҳама ором', 'all calm'), P(', открытых происшествий нет.', ', ҳодисаи кушода нест.', ', no open problems.'),
    P('На карте', 'Дар харита', 'On the map'), P('Вода дошла до', 'Об расид ба', 'Water reached'),
    P('проблема', 'мушкил', 'problem'), P('проблемы', 'мушкил', 'problems'), P('проблем', 'мушкил', 'problems'),
    P('проблема,', 'мушкил,', 'problem,'), P('проблемы,', 'мушкил,', 'problems,'), P('проблем,', 'мушкил,', 'problems,'),
    P('решена за сутки', 'дар як шабонарӯз ҳал шуд', 'solved today'), P('решены за сутки', 'дар як шабонарӯз ҳал шуданд', 'solved today'), P('решено за сутки', 'дар як шабонарӯз ҳал шуданд', 'solved today'),
    P('За сутки ничего не решили.', 'Дар як шабонарӯз ҳеҷ чиз ҳал нашуд.', 'Nothing solved today.'), P('Открытых проблем нет.', 'Мушкили кушода нест.', 'No open problems.'),
    P('Сообщение в боте 4 жителям', 'Паём дар бот ба 4 сокин', 'Bot message to 4 residents'),
  ]);

  // phrases with numbers, times and place names; $n are kept as they are
  const RULES = [
    [`^${N} квартир$`, '$1 хонадон', '$1 flats'],
    ['^(\\d+)-(?:[йя]|ум|юм) микрорайон$', 'микрорайони $1', 'microdistrict $1'],
    ['^улица (.+)$', 'кӯчаи $1', '$1 Street'],
    ['^проспект (.+)$', 'хиёбони $1', '$1 Avenue'],
    ['^(.+) бар, до (\\d+) этажа$', '$1 бар, то ошёнаи $2', '$1 bar, up to floor $2'],
    [`^${N} л$`, '$1 л', '$1 L'],
    [`^${N} литров$`, '$1 литр', '$1 litres'],
    [`^${N} дн\\.$`, '$1 рӯз', '$1 days'],
    ['^с (\\d\\d:\\d\\d)(\\.?)$', 'аз соати $1$2', 'since $1$2'],
    ['^с (\\d+) декабря$', 'аз $1 декабр', 'since $1 December'],
    ['^в (\\d\\d:\\d\\d)\\.$', 'соати $1.', 'at $1.'],
    ['^закрыта в (\\d\\d:\\d\\d)$', 'соати $1 пӯшида шуд', 'closed at $1'],
    ['^закончено в (\\d\\d:\\d\\d)$', 'соати $1 тамом шуд', 'finished at $1'],
    ['^(\\d\\d:\\d\\d), (\\d+) фото$', '$1, $2 акс', '$1, $2 photos'],
    ['^1 жалоба$', '1 шикоят', '1 complaint'],
    ['^(\\d+) жалоб[аы]?$', '$1 шикоят', '$1 complaints'],
    ['^(\\d+) зон[аы]?$', '$1 минтақа', '$1 zones'],
    ['^· (\\d+) мест[ао]? на одной ветке$', '· $1 ҷой дар як шоха', '· $1 places on one branch'],
    ['^(\\d+) мест[ао]? на одной ветке$', '$1 ҷой дар як шоха', '$1 places on one branch'],
    ['^скорее всего одна причина, (\\d+) жалоб[аы]?$', 'эҳтимол як сабаб, $1 шикоят', 'most likely one cause, $1 complaints'],
    ['^Показать ещё (\\d+)$', 'Боз $1-тоашро нишон додан', 'Show $1 more'],
    ['^Показать все (\\d+) кварталов$', 'Ҳамаи $1 маҳалларо нишон додан', 'Show all $1 blocks'],
    ['^ниже ещё (\\d+) строк[аи]?, прокрутите список$', 'дар поён боз $1 сатр, рӯйхатро гардонед', '$1 more rows below, scroll the list'],
    ['^из (\\d+) кварталов$', 'аз $1 маҳалла', 'of $1 blocks'],
    ['^← Все проблемы, (.+)$', '← Ҳамаи мушкилҳо, $1', '← All problems, $1'],
    ['^В (.+) нет воды,$', 'Дар $1 об нест,', '$1 has no water,'],
    ['^В (\\d+) местах? нет воды, и$', 'Дар $1 ҷой об нест ва', 'No water in $1 places, and'],
    ['^В (.+) вечером$', 'Дар $1 бегоҳ', 'In $1 in the evening'],
    ['^У (.+) вода$', 'Дар $1 об', 'At $1 water'],
    ['^В (.+) напор не доходит$', 'Дар $1 фишор намерасад', 'In $1 the pressure does not reach'],
    ['^Напор в (.+)$', 'Фишор дар $1', 'Pressure in $1'],
    ['^(\\d+) мест[ао]? без воды или с грязной водой$', '$1 ҷой бе об ё бо оби ифлос', '$1 places without water or with dirty water'],
    ['^(\\d+) с напором или утечкой$', '$1 бо фишори паст ё обравӣ', '$1 with low pressure or a leak'],
    ['^(\\d+) с плановыми работами$', '$1 бо корҳои нақшавӣ', '$1 with planned works'],
    ['^, (\\d+) с напором или утечкой, (\\d+) с плановыми работами\\.$', ', $1 бо фишори паст ё обравӣ, $2 бо корҳои нақшавӣ.', ', $1 with low pressure or a leak, $2 with planned works.'],
    ['^, (\\d+) с напором или утечкой\\.$', ', $1 бо фишори паст ё обравӣ.', ', $1 with low pressure or a leak.'],
    ['^, (\\d+) с плановыми работами\\.$', ', $1 бо корҳои нақшавӣ.', ', $1 with planned works.'],
    ['^(\\d+) из них прислали жители через бот прямо сейчас\\. (.+)$', '$1-тоашро сокинон ҳозир тавассути бот фиристоданд. ‹$2›', '$1 of them came from residents through the bot just now. ‹$2›'],
    ['^Первая жалоба пришла в (\\d\\d:\\d\\d)\\. Бот уже ответил каждому жителю\\. Когда диспетчер нажмёт на телефоне «бригада выехала» или «вода пошла», бот сам напишет всем, кто подписан на эту зону\\.$',
      'Шикояти аввал соати $1 омад. Бот ба ҳар сокин ҷавоб дод. Вақте ки диспетчер дар телефон «бригада баромад» ё «об омад»-ро пахш кунад, бот худаш ба ҳамаи обуначиёни ин минтақа менависад.',
      'The first complaint came at $1. The bot has answered every resident. When the dispatcher taps "crew sent" or "water back" on the phone, the bot writes to everyone subscribed to this zone.'],
    ['^Первая жалоба пришла в (\\d\\d:\\d\\d)\\. Бот уже ответил каждому жителю\\. Когда диспетчер нажмёт на телефоне «бригада выехала» или «вода пошла», бот сам напишет (\\d+) подписчик\\S* в этой зоне\\.$',
      'Шикояти аввал соати $1 омад. Бот ба ҳар сокин ҷавоб дод. Вақте ки диспетчер дар телефон «бригада баромад» ё «об омад»-ро пахш кунад, бот худаш ба $2 обуначии ин минтақа менависад.',
      'The first complaint came at $1. The bot has answered every resident. When the dispatcher taps "crew sent" or "water back" on the phone, the bot writes to the $2 subscribers in this zone.'],
    ['^(.+)\\. Скорее всего причина одна и сидит выше по трубе: задвижка, порыв или насос\\. Одна бригада на ветку закроет все (\\d+) жалоб\\S* разом, искать по дворам нет смысла\\.$',
      '$1. Эҳтимол сабаб як аст ва болотар дар қубур: задвижка, кафидан ё насос. Як бригада ба шоха ҳамаи $2 шикоятро якбора мебандад, дар ҳавлиҳо ҷустан маъно надорад.',
      '$1. Most likely there is one cause further up the pipe: a valve, a burst or a pump. One crew on the branch closes all $2 complaints at once; searching yard by yard is pointless.'],
    ['^(.+) Бот разослал это (\\d+) подписчик\\S* в этих зонах\\.$', '‹$1› Бот инро ба $2 обуначӣ дар ин минтақаҳо фиристод.', '‹$1› The bot sent this to $2 subscribers in these zones.'],
    ['^Меняем задвижку на магистрали\\. Наберите запас воды заранее\\. Когда вода пойдёт, бот напишет\\.$', 'Задвижкаро дар магистрал иваз мекунем. Пешакӣ захираи об гиред. Вақте ки об меояд, бот менависад.', 'We are replacing a valve on the main. Store water in advance. The bot will write when it is back.'],
    [`^Написать ${N} семьям$`, 'Ба $1 оила навиштан', 'Message $1 families'],
    [`^Предупредить ${N} семей$`, '$1 оиларо огоҳ кардан', 'Warn $1 families'],
    ['^Повторная проба в (.+)$', 'Намунаи такрорӣ дар $1', 'Second sample in $1'],
    ['^хлор (.+) · (.+) NTU$', 'хлор $1 · $2 NTU', 'chlorine $1 · $2 NTU'],
    ['^Жалоб (\\d+), (.+) жалуется на напор$', '$1 шикоят, $2 аз фишор шикоят мекунад', '$1 complaints, $2 reports low pressure'],
    ['^Жалоб (\\d+), все из одной ветки$', '$1 шикоят, ҳама аз як шоха', '$1 complaints, all from one branch'],
    ['^на человека в сутки\\. В Сингапуре (\\d+)\\.$', 'ба як нафар дар шабонарӯз. Дар Сингапур $1.', 'per person a day. Singapore uses $1.'],
    ['^Больше всех (.+), (\\d+) л\\. Счётчик стоит у (\\d+)% квартир, остальные платят по норме и свой расход не видят\\.$', 'Аз ҳама зиёд $1, $2 л. Ҳисобкунак дар $3% хонадонҳо ҳаст, боқимонда аз рӯи меъёр пардохт мекунанд ва сарфи худро намебинанд.', 'The most is $1, $2 L. $3% of flats have a meter; the rest pay a flat rate and never see their use.'],
    ['^(.+): (\\d+) л на человека$', '$1: $2 л ба як нафар', '$1: $2 L per person'],
    ['^Расход по часам вчера \\(синяя линия\\) и среднее, (.+) \\(серая\\)\\. (.+) квартир, счётчики у (\\d+)%\\.$', 'Сарф аз рӯи соатҳо дирӯз (хати кабуд) ва миёна, $1 (хокистарӣ). $2 хонадон, ҳисобкунак дар $3%.', 'Use by hour yesterday (blue line) and the average for $1 (grey). $2 flats, $3% metered.'],
    ['^Если (.+) будет тратить как (.+)$', 'Агар $1 мисли $2 сарф кунад', 'If $1 used water like $2'],
    ['^Экономия (.+) м³ в сутки, это (.+) сомони в год\\. Первый шаг: счётчики в (.+) квартирах без них\\.$', 'Сарфаи $1 м³ дар шабонарӯз, яъне $2 сомонӣ дар сол. Қадами аввал: ҳисобкунак дар $3 хонадони бе он.', 'Saves $1 m³ a day, that is $2 somoni a year. First step: meters in the $3 flats without one.'],
    ['^До 150 л на человека 2,60 сомони за м³, выше 150 л 3,90, выше 250 л 5,20\\. Для (.+) счёт семьи из 5 человек: (\\d+) сомони в месяц вместо (\\d+)\\.$', 'То 150 л ба як нафар 2,60 сомонӣ барои м³, аз 150 л боло 3,90, аз 250 л боло 5,20. Барои $1 ҳисоби оилаи 5-нафара: $2 сомонӣ дар моҳ ба ҷои $3.', 'Up to 150 L per person 2.60 somoni per m³, above 150 L 3.90, above 250 L 5.20. In $1 a family of five pays $2 somoni a month instead of $3.'],
    ['^(.+), ноябрь\\. КПЭ-1 (.+) ч в сутки, КПЭ-3 недоходная вода (\\d+)%, КПЭ-6 собираемость (\\d+)%, КПЭ-10 счётчики (\\d+)%\\. Меньше всех часов с водой: (.+), (\\d+) ч\\.$', '$1, ноябр. НКС-1 $2 соат дар шабонарӯз, НКС-3 оби бедаромад $3%, НКС-6 ҷамъоварӣ $4%, НКС-10 ҳисобкунакҳо $5%. Камтарин соатҳои бо об: $6, $7 соат.', '$1, November. KPI-1 $2 h a day, KPI-3 non-revenue water $3%, KPI-6 collection $4%, KPI-10 meters $5%. Fewest hours of water: $6, $7 h.'],
    ['^(\\d+)% проб в норме$', '$1% намунаҳо муқаррарӣ', '$1% of samples normal'],
    ['^(\\d+) мин до бригады$', '$1 дақиқа то бригада', '$1 min to a crew'],
    ['^ночью течёт (.+)$', 'шабона мерезад $1', 'night flow $1'],
    ['^норма для квартала (.+)$', 'меъёр барои маҳалла $1', 'normal for the block $1'],
    ['^(\\d+) систем из (\\d+)$', '$1 система аз $2', '$1 systems of $2'],
    ['^\\. В (.+) воды нет (\\d+) д\\S+\\.$', '. Дар $1 $2 рӯз об нест.', '. $1 has had no water for $2 days.'],
    [`^Выплатить операторам ${N} сомони$`, 'Ба операторҳо $1 сомонӣ пардохтан', 'Pay operators $1 somoni'],
    ['^Мастера в (.+)$', 'Устоҳо ба $1', 'Repair crew to $1'],
    ['^(\\d+) операторов, (\\d+) подтверждённых дней по (\\d+) сомони\\. Меньше всех получат операторы (.+)\\.$', '$1 оператор, $2 рӯзи тасдиқшуда, ҳар рӯз $3 сомонӣ. Камтар аз ҳама операторҳои $4 мегиранд.', '$1 operators, $2 confirmed days at $3 somoni. The least goes to the operators of $4.'],
    ['^(\\d+) из них прислали жители через бот прямо сейчас\\.$', '$1-тоашро сокинон ҳозир тавассути бот фиристоданд.', '$1 of them came from residents through the bot just now.'],
    ['^Б-(\\d+) на месте$', 'Б-$1 дар ҷой', 'B-$1 on site'],
    ['^Б-(\\d+) едет$', 'Б-$1 дар роҳ', 'B-$1 on the way'],
    ['^Бригада на месте$', 'Бригада дар ҷой', 'Crew on site'],
    ['^Бригада нашла причину: (.+)\\.$', 'Бригада сабабро ёфт: ‹$1›.', 'The crew found the cause: ‹$1›.'],
    ['^Воду обещают к (\\d\\d:\\d\\d)\\.$', 'Обро то соати $1 ваъда медиҳанд.', 'Water is promised by $1.'],
    ['^Воду обещают завтра к (\\d\\d:\\d\\d)\\.$', 'Обро пагоҳ то соати $1 ваъда медиҳанд.', 'Water is promised by $1 tomorrow.'],
    ['^Жители ответили боту: (\\d+) «вода есть», (\\d+) «воды нет»\\.$', 'Сокинон ба бот ҷавоб доданд: $1 «об ҳаст», $2 «об нест».', 'Residents answered the bot: $1 "water is on", $2 "still no water".'],
    ['^причина: (.+)$', 'сабаб: ‹$1›', 'cause: ‹$1›'],
    ['^Б-(\\d+)$', 'Б-$1', 'B-$1'],
    ['^житель, (.+)$', 'сокин, $1', 'resident, $1'],
    ['^в (\\d\\d:\\d\\d)$', 'соати $1', 'at $1'],
    ['^1 жалоба из бота$', '1 шикоят аз бот', '1 complaint from the bot'],
    ['^(\\d+) жалоб\\S* из бота$', '$1 шикоят аз бот', '$1 complaints from the bot'],
    ['^В (.+) (другая проблема|течёт на улице|слабый напор|мутная вода)([,:])$', 'Дар $1 ‹$2›$3', '$1: ‹$2›$3'],
    // catch-all patterns last, so a specific sentence is matched before them
    ['^(.+) бар$', '$1 бар', '$1 bar'],
    ['^(.+) мг/л$', '$1 мг/л', '$1 mg/L'],
    ['^В (.+)$', 'Дар $1', 'In $1'],
    ['^(.+) тратит$', '$1 сарф мекунад', '$1 uses'],
    ['^(.+) как (.+)$', '$1 мисли $2', '$1 like $2'],
    ['^(.+) ч/сут$', '$1 соат/шабонарӯз', '$1 h/day'],
    ['^(.+) сомони$', '$1 сомонӣ', '$1 somoni'],
  ].map(([re, tg, en]) => [new RegExp(re), { tg, en }]);

  let lang = localStorage.getItem('lang') || 'ru';

  // in English, place names that stay in Cyrillic are spelled in Latin letters
  const LATIN = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r',
    с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya', ҳ: 'h', ҷ: 'j', ӣ: 'i', ӯ: 'u', қ: 'q', ғ: 'gh' };
  const latin = text => text.replace(/[\u0400-\u04ff]/g, ch => {
    const low = ch.toLowerCase(), out = LATIN[low] ?? ch;
    return ch === low || !out ? out : out[0].toUpperCase() + out.slice(1);
  });

  function tr(text, to = lang) {
    if (to === 'ru') return text;
    const t = text.trim();
    if (!t) return text;
    const pad = text.slice(0, text.indexOf(t[0])), tail = text.slice(text.lastIndexOf(t.at(-1)) + 1);
    const out = translate(t, to).replace(/ и /g, to === 'en' ? ' and ' : ' ва ');
    return pad + (to === 'en' ? latin(out) : out) + tail;
  }

  function translate(t, to) {
    if (EXACT.has(t)) return EXACT.get(t)[to];
    for (const [re, out] of RULES) {
      if (!re.test(t)) continue;
      // ‹…› marks a captured part that is itself a phrase to translate
      return t.replace(re, out[to]).replace(/‹(.+?)›/g, (_, inner) => translate(inner, to));
    }
    if (t.includes(' · ')) return t.split(' · ').map(part => translate(part, to)).join(' · ');
    return t;
  }

  const SKIP = new Set(['SCRIPT', 'STYLE']);
  function apply(node, to = lang) {
    if (node.nodeType === 3) {
      if (SKIP.has(node.parentNode?.nodeName) || node.parentElement?.closest('[translate=no]')) return;
      if (node.nodeValue !== node.__shown) node.__ru = node.nodeValue;
      node.__shown = tr(node.__ru, to);
      if (node.nodeValue !== node.__shown) node.nodeValue = node.__shown;
      return;
    }
    if (node.nodeType === 1 && !SKIP.has(node.nodeName)) node.childNodes.forEach(child => apply(child, to));
  }

  // while a switch is under way, text the page redraws may already belong to the new language
  let during = null;
  const langOf = node => during?.(node) ?? lang;

  // text the page itself just wrote; text this file wrote is left alone, it may be mid-switch
  const fresh = node => node.nodeType !== 3 || node.nodeValue !== node.__shown;
  const observer = new MutationObserver(list => list.forEach(m => m.type === 'characterData'
    ? fresh(m.target) && apply(m.target, langOf(m.target))
    : m.addedNodes.forEach(n => fresh(n) && apply(n, langOf(n)))));

  function set(next) {
    lang = next;
    localStorage.setItem('lang', next);
    document.documentElement.lang = next;
    apply(document.body);
  }

  function start() {
    document.documentElement.lang = lang;
    apply(document.body);
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  // redraw one part of the page in another language while the rest stays as it is
  return { start, set, apply, set during(fn) { during = fn; }, get lang() { return lang; }, tr };
})();
