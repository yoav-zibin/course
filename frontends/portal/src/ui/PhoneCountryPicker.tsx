import React,{useMemo,useState} from 'react';
import {View} from 'react-native';
import {phoneLoginCountries,type CountryCode} from '../core/phone-login';
import {copyText} from '../platform/i18n';
import {Button,Copy,Field,Row} from './components';

export function PhoneCountryPicker({country, locale, onSelect}: {
  country?: CountryCode; locale: string; onSelect: (country: CountryCode) => void;
}) {
  const [open,setOpen]=useState(false),[search,setSearch]=useState('');
  const countries=useMemo(()=>phoneLoginCountries(locale),[locale]);
  const current=countries.find(option=>option.country===country);
  const filter=search.trim().toLocaleLowerCase(locale);
  const matches=countries.filter(option=>option.label.toLocaleLowerCase(locale).includes(filter) ||
    option.country.toLowerCase()===filter);
  return <View style={{gap:8}}>
    <Row><Button compact secondary expanded={open} onPress={()=>{setSearch('');setOpen(!open);}}
      label={copyText('Choose phone country or region')}>
      {current?.label || copyText('Choose phone country or region')}
    </Button></Row>
    {open&&<>
      <Field label={copyText('Search countries or regions')} value={search} onChangeText={setSearch}/>
      {matches.length ? <Row>{matches.slice(0,12).map(option=><Button key={option.country}
        compact secondary onPress={()=>{onSelect(option.country);setOpen(false);}}>{option.label}</Button>)}</Row>
        : <Copy muted small>{copyText('No matching countries or regions.')}</Copy>}
    </>}
  </View>;
}
