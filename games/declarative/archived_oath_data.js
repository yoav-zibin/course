function oathVocabulary(table){
  return Object.fromEntries(table.split(';').map(row=>row.trim()).filter(Boolean).map(row=>row.split('=')));
}

const OATH={
  types: `
accept_ancient_pact accept_attack_defeat accept_attack_victory accept_chronicle_citizenship accept_exchange
accept_forced_citizenship accept_forced_travel add_banner_secret adjudicate_contract allow_ally
allow_warband_move approve_travel_payment attack_pool back_to_play banish_travel battle_done battle_plan begin
begin_citizenship blackmail_relic blood_pact bottom_drawn_relic brass_travel break_relic build_edifice
buried_giant burn_banish_favor burn_banner_secret cage_return campaign_defender cancel cancel_exchange
cannot_travel change_end_die choose_board choose_citizen_relic choose_oath choose_plan_user chronicle_suit
citizenship_offer configure_forced_travel conspiracy_banner conspiracy_relic continue_session convoy_discard
counter_exchange declare_targets decline_chronicle_citizenship decline_defense decline_defense_jinx
decline_exchange decline_forced_citizenship decline_forced_travel decline_relic_thief decline_sneak_attack
decline_sticky decline_travel_payment defeat_loss deny_ally deny_warband_move discard_adviser
discard_battle_plan discard_capacity discard_destination discard_drawn discard_faceup discard_for_site
discard_kept done empty_cage enchantress_swap evict_adviser exchange_evict exchange_partner exile_citizen
eye_adviser eye_relic eye_site fallen_spire favor_start_bank feed_favor finish_campaign finish_citizenship
finish_session forced_citizen_relic gain_bank garrison_site gathering_exchange heal_archive herd_swap
home_bank homestead horned_swap hospitality_bank hunt_relic hunter_bottom_relic hunter_keep_relic
inquisitor_peek invoke_contract jinx_attack_roll jinx_gambling_roll jinx_thief_roll join_defense
join_gathering judge_contract keep_attack_roll keep_cards keep_defense_roll keep_gambling_roll
keep_secret_down keep_secret_up keep_thief_roll kill_board level_banks modifier muster_card nature_bank
no_favor offer_chronicle_citizenship offer_peek opening_adviser opening_discard palanquin pay_blackmail
pay_dissent pay_plague peek_relic peek_reliquary piper_move place_force play_adviser play_card play_facedown
prepare_site propose_exchange ready recover_banner recover_relic refill_relic refuse_blackmail remote_campaign
remove_modifier repair_edifice replace_nomad_discards replace_purple request_defense_jinx request_sneak_attack
resettle resolve_exchange resolve_played resolve_win_plan rest rest_power resume_contract return_fae_relic
return_favor return_unused_cage revelation_burn riots_suit sacrifice_to_win sacrifice_unit salad_bank
scry_discard search_source second_chance second_wind_campaign second_wind_travel seize_target self_exile
share_vision show_adviser shrouded_destination siege_site site_garrison skeleton_peek skip_banish_burn
skip_banish_travel skip_chronicle_citizenship skip_second_wind skip_sneak_attack skull_loss slum_discard
slum_keep stay_gathering sticky_kill_all swap_dispossessed swap_facedown take_drawn_relic take_favor
take_follow_campaign take_follow_travel take_home_relic take_secret take_site_favor take_site_secret
take_skeleton_relic take_title tame_card terror_board terror_move terror_site toggle_target trade_card
travel_site twin_swap use_defense_jinx use_power use_relic_thief use_sneak_attack wake warband_move whistle
witch_give_favor witch_give_secret wrestler_sacrifice delegate_action pass_contract_priority
replace_hospital_purple
`.trim().split(/\s+/),
  roots: `
able absent act action actual add adviser affordable after against agreed all allowed ally amount and another
any anyone applies arcane arrives as at attack attacker attackers attacking bandit bandits bank banner battle
beast binding blind blocks board bonus bottom box breach burn by cage campaign can cannot capacity card
chancellor check choose chronicle citizen citizenship clockwise co coast coin color common contain conversion
cost count cradle crown current deaths deck declare defeat defender defense denizen destination dice die
different discard discord dispossessed do double down draw during each empire empty end enemy entering even
except exception exchange exclude exile facedown faceup facing favor first flip floor for force forced free
from front full future gain game garrison give hearth here hidden highest hinterland hold holder hollow
homeland hospital human if ignore immediate imperial in inactive include incoming increase instead intact
judgment keep kill labor last later least leave limit located locked loss lowest map marker marriage match may
minimum minor mob modifier modify most move must muster nearest negotiated new no nomad non normal not number
oathkeeper occupied of offer old on once one only optional or order origin other otherwise own owner pawn pay
payment peek peeking penalty per permission place placement plan play player pool power preserved previous put
random reason receive recover region relic relics reliquary remotely remove replace requires reroll resource
rest result return reveal roll rule ruled ruler sacrifice sacrificed same save search secret seize self
separate share shared shield shuffle side single site skip skull space start still stop strictly successor
suit supply survive swap sword symbol take target temporarily terms that their then they this those ties title
to top total trade trading travel treat turn twice two unchanged unclear unless unlimited unlocked until up
use usurper value victory virtual vision voluntary volunteer wake warband when win with world would x accept
allow approve archive back banish begin break build cancel change configure continue contract counter decline
deny done edifice evict feed finish follow heal home invoke join oath opening partner prepare propose purple
ready refill refuse remote repair request resettle resolve resume second session show source stay toggle
unused index direction edge provinces setup neutral false true prophet nonempty slot wait step delegate traits
red blue yellow white black page filter term token message persistent kind pass priority active fulfilled
broken pending digital convention unspecified
`.trim().split(/\s+/),
  aliases: oathVocabulary(`
actually=actual;advisers=adviser;allies=ally;banks=bank;banners=banner;burned=burn;burns=burn;cards=card;
chooses=choose;citizens=citizen;contains=contain;counts=count;declared=declare;defeated=defeat;
defeats=defeat;defenders=defender;defending=defense;discarded=discard;discards=discard;drawn=draw;
excludes=exclude;excluded=exclude;gains=gain;given=give;held=hold;holds=hold;ignores=ignore;
included=include;including=include;keeps=keep;kept=keep;killed=kill;kills=kill;leaves=leave;
matching=match;moved=move;places=place;played=play;players=player;plays=play;powers=power;
received=receive;removed=remove;revealed=reveal;rules=rule;saved=save;secrets=secret;sites=site;
suits=suit;taken=take;takes=take;targeted=target;treated=treat;treats=treat;uses=use;using=use;
visions=vision;volunteers=volunteer;actions=action;modifiers=modifier;penalties=penalty;symbols=symbol;
surviving=survive;user=player;used=use;inquisitor=#38;judge=judgment;adjudicate=judgment;citizen=citizen;
resolve=resolve;response=receive;draft=prepare;capacity=capacity;adjust=modify;result=result;
fulfilled=fulfilled;broken=broken;pending=pending;unclear=unclear;waiting=wait;targeting=target;
placement=placement;choose=choose;payment=payment;pact=#166;ancient=#166;giant=#239;buried=#239;
brass=#213;hunter=#126;hunt=#126;skeleton=#223;scry=#19;thief=#95;jinx=#68;sticky=#211;palanquin=#107;
convoy=#151;gathering=#27;blackmail=#82;dissent=#84;plague=#65;piper=#182;homestead=#127;horned=#216;
hospitality=#171;nature=#191;revelation=#63;riots=#91;salad=#147;slum=#244;siege=#116;tame=#37;twin=#170;
witch=#77;wrestler=#1;enchantress=#96;terror=#61;herd=#30;shrouded=#255;wind=#16;sneak=#98;blood=#62;
fallen=#208;spire=#208;fae=#180;level=#135;scepter=#231;capture=take;caught=hold;hidden=hidden;
tradecard=trade;citizenship=citizenship;slots=slot;indices=index;colors=color;locations=site;
allocations=place;owners=ruler;reports=judgment;consent=accept;consents=accept;boon=gain;offers=offer;
removal=remove;archive=archive;world=world;target=target;stage=step;exchanges=exchange;
permissions=permission;supremacy=site;devotion=secret;protection=relic;people=favor;wakefavor=wake;
setup=setup;active=active;oath=oath;banish=banish;relics=relic;once=once;titles=title;endgame=end;
dead=kill;usurper=usurper;goals=oath;exiling=citizenship;outcome=result;opening=opening;winning=win;
slot=slot;conspiracy=#232;targets=target;eye=#226;gambling=#93;unit=warband;units=warband;
warbands=warband;whistle=#218;over=finish;court=contract;diplomacy=exchange;execute=resolve;major=action;
engines=#65;triggers=after;days=#147;choice=choose;tie=ties;finished=finish;left=leave;goal=oath;
report=judgment;text=message;worship=#173;kind=kind;allocate=place;losses=loss;plans=plan;
redistribute=move;pre=first;skulls=skull;window=priority;land=site;either=any;messenger=#105;warning=#25;
replaced=replace;
`),
  phrases: oathVocabulary(`
exile_citizen=remove citizenship;self_exile=remove own citizenship;second_chance=#181;
second_wind_campaign=#16 campaign;second_wind_travel=#16 travel;skip_second_wind=skip #16;
decline_sneak_attack=decline #98;request_sneak_attack=request #98;use_sneak_attack=use #98;
skip_sneak_attack=skip #98;fallen_spire=#208;buried_giant=#239;accept_ancient_pact=accept #166;
peace_envoy=#125;blood_pact=#62;empty_cage=return cage;defeat_loss=defeat loss;end_die=end die;
take_follow_campaign=take follow campaign;take_follow_travel=take follow travel;
contract_judgment=contract judgment;battle_plan=battle plan;setup_opening=setup opening;
chronicle_oath=chronicle oath;chronicle_rebuild=chronicle build;campaign_targets=campaign target;
campaign_attack_pool=campaign attack pool;campaign_attack_plans=campaign attack plan;
campaign_defense_plans=campaign defense plan;campaign_placement=campaign placement;
campaign_banish=campaign banish;campaign_roll=campaign roll;free_power=free power;take_title=take title;
delegate_action=delegate;contract_window=contract priority;
`),
  locked: [5, 15, 28, 44, 72, 73, 74, 80, 85, 86, 88, 89, 92, 94, 97, 111, 121, 123, 129, 133, 145, 148, 152, 166, 174, 185, 193, 194, 196, 199, 201, 203, 205, 206, 207, 209, 210],
};
