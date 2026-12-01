import * as React from "react";
import {Text} from "@fluentui/react-components";

export interface IDetailRowProps {
    label: string;
    value: React.ReactNode;
}

const DetailRow: React.FC<IDetailRowProps> = ({label, value}: IDetailRowProps): React.JSX.Element | null => {
    if (value === null || value === undefined || value === '') return null;

    return (
        <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            gap: '1rem',
            padding: '.25rem 0'
        }}>
            <Text size={200} style={{flex: '0 0 auto'}}>{label}</Text>
            <Text size={200} style={{
                minWidth: 0,
                textAlign: 'right',
                whiteSpace: 'pre-line',
                wordBreak: 'break-word'
            }}>{value}</Text>
        </div>
    );
};

export default DetailRow;
